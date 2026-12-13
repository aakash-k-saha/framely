import { eq } from 'drizzle-orm';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { ApiErrorBody, DeletionResponse, MeResponse, SessionsResponse, Settings, SettingsPatch } from '@framely/shared';
import type { AuthService } from '../auth/service';
import { toUser } from '../auth/service';
import type { Db } from '../db/client';
import { userSettings } from '../db/schema';
import { timed } from '../timing';
import { requestMeta } from './auth';

type SettingsRow = typeof userSettings.$inferSelect;
const toSettings = (s: SettingsRow): Settings => ({
  theme: s.theme,
  onboarded: s.onboarded,
  recapEnabled: s.recapEnabled,
  recapLastMonth: s.recapLastMonth,
  recapDesignId: s.recapDesignId,
  recapHidden: s.recapHidden,
});

const errors = { 400: ApiErrorBody, 401: ApiErrorBody, 404: ApiErrorBody };

/** The signed-in person's account, settings and devices. Every route here needs an access token. */
export function meRoutes(auth: AuthService, db: Db): FastifyPluginAsyncZod {
  return async (app) => {
    app.decorateRequest('session', null as never);
    app.decorateRequest('user', null as never);
    app.addHook('onRequest', async (req) => {
      const { user, session } = await auth.authenticate(req.headers.authorization);
      req.userId = user.id;
      req.user = user;
      req.session = session;
    });

    const loadSettings = async (userId: string) => {
      const [s] = await timed('db', () => db.insert(userSettings).values({ userId }).onConflictDoNothing().returning());
      if (s) return s;
      const [existing] = await timed('db', () => db.select().from(userSettings).where(eq(userSettings.userId, userId)));
      return existing!;
    };

    app.get('/me', { config: { logGroup: 'read' }, schema: { tags: ['account'], response: { 200: MeResponse, ...errors } } }, async (req) => ({
      user: toUser(req.user),
      settings: toSettings(await loadSettings(req.user.id)),
    }));

    app.patch('/me/settings', { config: { logGroup: 'write' }, schema: { tags: ['account'], body: SettingsPatch, response: { 200: Settings, ...errors } } }, async (req) => {
      await loadSettings(req.user.id);
      const [s] = await timed('db', () => db.update(userSettings).set({ ...req.body, updatedAt: new Date() }).where(eq(userSettings.userId, req.user.id)).returning());
      return toSettings(s!);
    });

    app.get('/me/sessions', { config: { logGroup: 'read' }, schema: { tags: ['account'], response: { 200: SessionsResponse, ...errors } } }, async (req) => ({
      sessions: (await auth.listSessions(req.user.id)).map((s) => ({
        id: s.id,
        deviceName: s.deviceName,
        platform: s.platform,
        appVersion: s.appVersion,
        createdAt: s.createdAt.toISOString(),
        lastSeenAt: s.lastSeenAt.toISOString(),
        current: s.id === req.session.id,
      })),
    }));

    app.delete('/me/sessions/:id', { config: { logGroup: 'auth' }, schema: { tags: ['account'], params: z.object({ id: z.uuid() }), response: { 204: z.null(), ...errors } } }, async (req, reply) => {
      const own = req.params.id === req.session.id;
      await auth.revokeSession(req.user.id, req.params.id, own ? 'signed_out' : 'signed_out_remotely', requestMeta(req), req.session.id);
      return reply.status(204).send(null);
    });

    app.post('/auth/signout', { config: { logGroup: 'auth' }, schema: { tags: ['auth'], response: { 204: z.null(), ...errors } } }, async (req, reply) => {
      await auth.revokeSession(req.user.id, req.session.id, 'signed_out', requestMeta(req), req.session.id);
      return reply.status(204).send(null);
    });

    app.post('/me/deletion', { config: { logGroup: 'audit' }, schema: { tags: ['account'], response: { 200: DeletionResponse, ...errors } } }, async (req) => ({
      user: toUser(await auth.requestDeletion(req.user, req.session.id, requestMeta(req))),
    }));

    app.delete('/me/deletion', { config: { logGroup: 'audit' }, schema: { tags: ['account'], response: { 200: DeletionResponse, ...errors } } }, async (req) => ({
      user: toUser(await auth.cancelDeletion(req.user, req.session.id, requestMeta(req))),
    }));
  };
}
