import { ZipArchive } from 'archiver';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import type { AuthService } from '../auth/service';
import { toUser } from '../auth/service';
import { asUser, scoped, type Db } from '../db/client';
import { designs, photoAnnotations, photos, userSettings } from '../db/schema';
import { toDesign } from '../designs/service';
import type { Storage } from '../storage';
import { requestMeta } from './auth';
import { requireAuth } from './requireAuth';

const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic' };

/**
 * Download my data (PRD 5.1): one zip with the account, settings, every design (Recently deleted
 * included) and every photo's original exactly as uploaded, metadata and location included.
 */
export function exportRoutes(auth: AuthService, db: Db, appDb: Db, storage: Storage): FastifyPluginAsyncZod {
  const mine = scoped(appDb);
  return async (app) => {
    requireAuth(app, auth);
    app.get('/me/export', { config: { logGroup: 'audit' }, schema: { tags: ['account'] } }, async (req, reply) => {
      const ownerId = req.user.id;
      const [settings] = await db.select().from(userSettings).where(eq(userSettings.userId, ownerId));
      // The account's designs, photos and AI readings, read where row-level security limits them to this account.
      const { ds, ps, notes } = await asUser(appDb, ownerId, async () => {
        const ds = await mine.select().from(designs).where(eq(designs.ownerId, ownerId));
        const ps = await mine.select().from(photos).where(and(eq(photos.ownerId, ownerId), eq(photos.status, 'ready'), isNull(photos.deletedAt)));
        const notes = ps.length ? await mine.select().from(photoAnnotations).where(inArray(photoAnnotations.photoId, ps.map((p) => p.id))) : [];
        return { ds, ps, notes };
      });
      await auth.audit('data_exported', requestMeta(req), { userId: ownerId, sessionId: req.session.id }, { designs: ds.length, photos: ps.length });

      const zip = new ZipArchive({ zlib: { level: 6 } });
      const day = new Date().toISOString().slice(0, 10);
      zip.append(JSON.stringify({ exportedAt: new Date().toISOString(), user: toUser(req.user), settings: settings ?? null }, null, 2), { name: 'account.json' });
      zip.append(JSON.stringify({ designs: ds.map(toDesign) }, null, 2), { name: 'designs.json' });
      zip.append(JSON.stringify({ photos: ps.map((p) => {
        const a = notes.find((n) => n.photoId === p.id);
        return { id: p.id, contentType: p.contentType, width: p.width, height: p.height, bytes: p.bytes, createdAt: p.createdAt.toISOString(), ai: a ? { description: a.description, tags: a.tags, model: a.model } : null };
      }) }, null, 2), { name: 'photos.json' });
      zip.append(
        'Framely export\n\naccount.json  your account and settings\ndesigns.json  every design; frames refer to photos by photoId\nphotos.json   details of each photo and what the AI read in it\nphotos/       each photo as you uploaded it, named by photoId\n',
        { name: 'README.txt' },
      );
      reply.header('content-type', 'application/zip');
      reply.header('content-disposition', `attachment; filename="framely-export-${day}.zip"`);
      // Photos are added one at a time as the zip is sent, so a large library never sits in memory.
      void (async () => {
        try {
          for (const p of ps) {
            const ext = EXT[p.contentType ?? ''] ?? 'bin';
            const body = await storage.stream(p.storageKey);
            await new Promise<void>((resolve, reject) => {
              zip.once('entry', () => resolve());
              zip.once('error', reject);
              zip.append(body as never, { name: `photos/${p.id}.${ext}` });
            });
          }
          await zip.finalize();
        } catch (e) {
          req.log.error({ kind: 'error', err: e }, 'export failed while streaming');
          zip.abort();
        }
      })();
      return reply.send(zip);
    });
  };
}
