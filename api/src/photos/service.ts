import { and, eq, isNull } from 'drizzle-orm';
import { PHOTO_PART_BYTES, type Photo, type PhotoAnnotation, type PhotoSizeName } from '@framely/shared';
import type { Db } from '../db/client';
import { photoAnnotations, photos, photoVariants } from '../db/schema';
import { AppError } from '../errors';
import type { Events } from '../events';
import { READ_LINK_SECONDS, UPLOAD_LINK_SECONDS, type Storage } from '../storage';
import { timed } from '../timing';
import { processPhoto } from './process';

type PhotoRow = typeof photos.$inferSelect;
type VariantRow = typeof photoVariants.$inferSelect;

const keyFor = (ownerId: string, photoId: string, size: PhotoSizeName) => `${ownerId}/${photoId}/${size}`;

/**
 * Photos (PRD 7.3). The phone uploads the original in parts straight to storage with signed
 * links; the API never carries the bytes. When the upload is complete, a job makes the sizes.
 */
export function createPhotoService({ db, storage, events, enqueue, now = () => new Date() }: {
  db: Db; storage: Storage; events: Events; enqueue: (photoId: string) => Promise<void>; now?: () => Date;
}) {
  async function row(ownerId: string, id: string): Promise<PhotoRow> {
    const [r] = await timed('db', () => db.select().from(photos).where(and(eq(photos.id, id), eq(photos.ownerId, ownerId), isNull(photos.deletedAt))));
    if (!r) throw new AppError('NOT_FOUND', { photoId: id });
    return r;
  }

  async function toPhoto(r: PhotoRow, variants?: VariantRow[]): Promise<Photo> {
    const vs = variants ?? (r.status === 'ready' ? await timed('db', () => db.select().from(photoVariants).where(eq(photoVariants.photoId, r.id))) : []);
    const expiresAt = new Date(Date.now() + READ_LINK_SECONDS * 1000).toISOString();
    const sizes: Photo['sizes'] = {};
    for (const v of vs) sizes[v.size] = { url: await storage.readLink(v.storageKey), width: v.width, height: v.height, bytes: v.bytes, expiresAt };
    const [a] = r.status === 'ready' || r.status === 'processing' ? await timed('db', () => db.select().from(photoAnnotations).where(eq(photoAnnotations.photoId, r.id))) : [];
    return {
      id: r.id, status: r.status, contentType: r.contentType, width: r.width, height: r.height, bytes: r.bytes,
      failureCode: r.failureCode, sizes, annotation: a ? { description: a.description, tags: a.tags, model: a.model } : null, createdAt: r.createdAt.toISOString(),
    };
  }

  function uploading(r: PhotoRow): asserts r is PhotoRow & { uploadId: string } {
    if (r.status !== 'uploading' || !r.uploadId) throw new AppError('VALIDATION_FAILED', { reason: `This photo is already ${r.status}`, status: r.status });
  }

  return {
    get: async (ownerId: string, id: string) => toPhoto(await row(ownerId, id)),

    /**
     * Saves what the AI read in an uploaded photo (PRD 5.7), while its sizes are made or after. The
     * latest reading wins; the person's other devices hear `photo.annotated` and stop reading it themselves.
     */
    async annotate(ownerId: string, id: string, input: PhotoAnnotation, deviceId: string | null): Promise<Photo> {
      const r = await row(ownerId, id);
      if (r.status !== 'ready' && r.status !== 'processing') throw new AppError('VALIDATION_FAILED', { reason: `This photo is ${r.status}`, status: r.status });
      const values = { description: input.description, tags: input.tags, model: input.model, updatedAt: now() };
      await timed('db', () => db.insert(photoAnnotations).values({ photoId: id, ...values }).onConflictDoUpdate({ target: photoAnnotations.photoId, set: values }));
      await events.publish(ownerId, { type: 'photo.annotated', id, deviceId });
      return toPhoto(r);
    },

    async start(ownerId: string, input: { contentType: string; bytes: number }) {
      const [r] = await timed('db', () =>
        db.insert(photos).values({ ownerId, storageKey: 'pending', declaredType: input.contentType, declaredBytes: input.bytes }).returning(),
      );
      const storageKey = keyFor(ownerId, r!.id, 'original');
      const uploadId = await storage.startUpload(storageKey, input.contentType);
      const [saved] = await timed('db', () => db.update(photos).set({ storageKey, uploadId }).where(eq(photos.id, r!.id)).returning());
      return { photo: await toPhoto(saved!, []), partBytes: PHOTO_PART_BYTES, partCount: Math.ceil(input.bytes / PHOTO_PART_BYTES) };
    },

    async partLinks(ownerId: string, id: string, partNumbers: number[]) {
      const r = await row(ownerId, id);
      uploading(r);
      const max = Math.ceil(r.declaredBytes / PHOTO_PART_BYTES);
      const bad = partNumbers.filter((n) => n > max);
      if (bad.length) throw new AppError('VALIDATION_FAILED', { fields: [{ field: 'partNumbers', message: `This upload has ${max} parts` }] });
      const expiresAt = new Date(Date.now() + UPLOAD_LINK_SECONDS * 1000).toISOString();
      return { links: await Promise.all(partNumbers.map(async (partNumber) => ({ partNumber, url: await storage.partLink(r.storageKey, r.uploadId, partNumber), expiresAt }))) };
    },

    /** The parts storage already has, so an interrupted upload continues from there. */
    async uploadedParts(ownerId: string, id: string) {
      const r = await row(ownerId, id);
      uploading(r);
      return { parts: await storage.uploadedParts(r.storageKey, r.uploadId) };
    },

    async complete(ownerId: string, id: string, parts: { partNumber: number; etag: string }[]) {
      const r = await row(ownerId, id);
      uploading(r);
      const stored = await storage.uploadedParts(r.storageKey, r.uploadId);
      const bytes = stored.reduce((n, p) => n + p.bytes, 0);
      if (stored.length !== Math.ceil(r.declaredBytes / PHOTO_PART_BYTES) || bytes !== r.declaredBytes) {
        throw new AppError('UPLOAD_FAILED', { reason: 'Not every part arrived', expectedBytes: r.declaredBytes, receivedBytes: bytes, partsReceived: stored.length });
      }
      try {
        await storage.finishUpload(r.storageKey, r.uploadId, [...parts].sort((a, b) => a.partNumber - b.partNumber));
      } catch (e) {
        throw new AppError('UPLOAD_FAILED', { reason: 'Storage refused the parts' }, e);
      }
      const [saved] = await timed('db', () =>
        db.update(photos).set({ status: 'processing', uploadId: null, bytes, updatedAt: now() }).where(eq(photos.id, r.id)).returning(),
      );
      await enqueue(r.id);
      return toPhoto(saved!, []);
    },

    /** The job: read the original, check it, store the sizes, and tell the owner's devices. */
    async process(id: string) {
      const [r] = await db.select().from(photos).where(eq(photos.id, id));
      if (!r || r.status !== 'processing') return;
      try {
        const original = await storage.get(r.storageKey);
        const out = await processPhoto(original);
        const variants: (typeof photoVariants.$inferInsert)[] = [
          { photoId: r.id, size: 'original', storageKey: r.storageKey, contentType: out.contentType, width: out.width, height: out.height, bytes: original.length },
        ];
        for (const s of out.sizes) {
          const key = keyFor(r.ownerId, r.id, s.size);
          await storage.put(key, s.body, 'image/jpeg');
          variants.push({ photoId: r.id, size: s.size, storageKey: key, contentType: 'image/jpeg', width: s.width, height: s.height, bytes: s.body.length });
        }
        await db.transaction(async (tx) => {
          await tx.insert(photoVariants).values(variants).onConflictDoNothing();
          await tx.update(photos).set({ status: 'ready', contentType: out.contentType, width: out.width, height: out.height, updatedAt: now() }).where(eq(photos.id, r.id));
        });
        await events.publish(r.ownerId, { type: 'photo.ready', id: r.id, deviceId: null });
      } catch (e) {
        const code = e instanceof AppError ? e.code : 'PHOTO_PROCESSING_FAILED';
        await db.update(photos).set({ status: 'failed', failureCode: code, updatedAt: now() }).where(eq(photos.id, r.id));
        await events.publish(r.ownerId, { type: 'photo.failed', id: r.id, deviceId: null });
        if (!(e instanceof AppError) || code === 'PHOTO_PROCESSING_FAILED') throw e;
      }
    },
  };
}

export type PhotoService = ReturnType<typeof createPhotoService>;
