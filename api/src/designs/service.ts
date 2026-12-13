import { and, desc, eq, inArray, isNull, isNotNull, lt, sql } from 'drizzle-orm';
import { DESIGN_RESTORE_DAYS, type Design, type DesignInput } from '@framely/shared';
import { afterCommit, asSystem, asUser, scoped, type Db } from '../db/client';
import { designs, photoAnnotations, photos } from '../db/schema';
import { AppError } from '../errors';
import { timed } from '../timing';
import type { Events } from '../events';

type Row = typeof designs.$inferSelect;

export const toDesign = (r: Row): Design => ({
  id: r.id,
  name: r.name,
  width: r.width,
  height: r.height,
  background: r.background,
  slides: r.slides,
  post: r.post ?? null,
  frames: r.frames as Design['frames'],
  version: r.version,
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
  deletedAt: r.deletedAt?.toISOString() ?? null,
});

/**
 * Designs, always read and written for one owner (PRD 9). A save must name the version it
 * started from; if another device saved first, nothing is overwritten.
 */
export function createDesignService({ db: appDb, systemDb, events, now = () => new Date() }: { db: Db; systemDb: Db; events: Events; now?: () => Date }) {
  // Every query runs in the account's own transaction (asUser), where row-level security applies.
  const db = scoped(appDb);
  const as = <T>(ownerId: string, fn: () => Promise<T>) => asUser(appDb, ownerId, fn);
  const publish = (...a: Parameters<Events['publish']>) => afterCommit(() => events.publish(...a));
  /** Every photo a design points at must be the owner's own and not deleted. */
  async function checkPhotos(ownerId: string, input: DesignInput) {
    const ids = [...new Set(input.frames.flatMap((f) => (f.photo ? [f.photo.photoId] : [])))];
    if (!ids.length) return;
    const found = await timed('db', () =>
      db.select({ id: photos.id }).from(photos).where(and(eq(photos.ownerId, ownerId), inArray(photos.id, ids), isNull(photos.deletedAt))),
    );
    const missing = ids.filter((id) => !found.some((f) => f.id === id));
    if (missing.length) throw new AppError('VALIDATION_FAILED', { fields: [{ field: 'frames', message: 'A frame points at a photo that is not in this account' }], photoIds: missing });
  }

  // A frame stores its photo id and size only: what the AI read is kept once, in photo_annotations (PRD 5.7).
  const values = (input: DesignInput) => ({
    name: input.name,
    width: input.width,
    height: input.height,
    background: input.background,
    slides: input.slides,
    post: input.post,
    frames: input.frames.map((f) => (f.photo ? { ...f, photo: { photoId: f.photo.photoId, width: f.photo.width, height: f.photo.height } } : f)),
  });

  const get = (ownerId: string, id: string, { includeDeleted = false } = {}): Promise<Row> => as(ownerId, async () => {
    const [row] = await timed('db', () => db.select().from(designs).where(and(eq(designs.id, id), eq(designs.ownerId, ownerId))));
    if (!row || (row.deletedAt && !includeDeleted)) throw new AppError('DESIGN_NOT_FOUND', { id });
    return row;
  });

  /** Designs as the app sees them: each photo with the description and tags the AI saved for it. */
  async function view(rows: Row[]): Promise<Design[]> {
    const list = rows.map(toDesign);
    const ids = [...new Set(list.flatMap((d) => d.frames.flatMap((f) => (f.photo ? [f.photo.photoId] : []))))];
    if (!ids.length) return list;
    const notes = new Map((await as(rows[0]!.ownerId, () => timed('db', () => db.select().from(photoAnnotations).where(inArray(photoAnnotations.photoId, ids))))).map((a) => [a.photoId, a]));
    return list.map((d) => ({
      ...d,
      frames: d.frames.map((f) => {
        const a = f.photo && notes.get(f.photo.photoId);
        return a && f.photo ? { ...f, photo: { ...f.photo, description: a.description, tags: a.tags } } : f;
      }),
    }));
  }

  return {
    view,
    viewOne: async (row: Row) => (await view([row]))[0]!,

    list: (ownerId: string, { deleted = false } = {}) => as(ownerId, () =>
      timed('db', () =>
        db.select().from(designs).where(and(eq(designs.ownerId, ownerId), deleted ? isNotNull(designs.deletedAt) : isNull(designs.deletedAt))).orderBy(desc(designs.updatedAt)),
      )),

    get,

    create: (ownerId: string, input: DesignInput, deviceId: string | null) => as(ownerId, async () => {
      await checkPhotos(ownerId, input);
      const t = now();
      const [row] = await timed('db', () => db.insert(designs).values({ ownerId, ...values(input), createdAt: t, updatedAt: t }).returning());
      await publish(ownerId, { type: 'design.saved', id: row!.id, version: row!.version, deviceId });
      return row!;
    }),

    save: (ownerId: string, id: string, baseVersion: number, input: DesignInput, deviceId: string | null) => as(ownerId, async () => {
      await checkPhotos(ownerId, input);
      if (baseVersion === 0) {
        // A new design, with the id the app gave it. If the id is taken, it was already created (another save won).
        const t = now();
        const [created] = await timed('db', () => db.insert(designs).values({ id, ownerId, ...values(input), createdAt: t, updatedAt: t }).onConflictDoNothing().returning());
        if (!created) {
          const current = await get(ownerId, id, { includeDeleted: true });
          throw new AppError('DESIGN_CHANGED_ELSEWHERE', { id, baseVersion, currentVersion: current.version });
        }
        await publish(ownerId, { type: 'design.saved', id, version: created.version, deviceId });
        return created;
      }
      const [row] = await timed('db', () =>
        db.update(designs)
          .set({ ...values(input), version: sql`${designs.version} + 1`, updatedAt: now() })
          .where(and(eq(designs.id, id), eq(designs.ownerId, ownerId), eq(designs.version, baseVersion), isNull(designs.deletedAt)))
          .returning(),
      );
      if (!row) {
        // Either it doesn't exist for this owner, or another device saved first.
        const current = await get(ownerId, id);
        throw new AppError('DESIGN_CHANGED_ELSEWHERE', { id, baseVersion, currentVersion: current.version });
      }
      await publish(ownerId, { type: 'design.saved', id, version: row.version, deviceId });
      return row;
    }),

    remove: (ownerId: string, id: string, deviceId: string | null) => as(ownerId, async () => {
      await get(ownerId, id);
      const [row] = await timed('db', () =>
        db.update(designs).set({ deletedAt: now(), version: sql`${designs.version} + 1`, updatedAt: now() }).where(and(eq(designs.id, id), eq(designs.ownerId, ownerId))).returning(),
      );
      await publish(ownerId, { type: 'design.deleted', id, version: row!.version, deviceId });
      return row!;
    }),

    restore: (ownerId: string, id: string, deviceId: string | null) => as(ownerId, async () => {
      const current = await get(ownerId, id, { includeDeleted: true });
      if (!current.deletedAt) return current;
      const [row] = await timed('db', () =>
        db.update(designs).set({ deletedAt: null, version: sql`${designs.version} + 1`, updatedAt: now() }).where(and(eq(designs.id, id), eq(designs.ownerId, ownerId))).returning(),
      );
      await publish(ownerId, { type: 'design.saved', id, version: row!.version, deviceId });
      return row!;
    }),

    /** Removes designs deleted more than 30 days ago. Returns how many. */
    purgeDeleted: () => asSystem(systemDb, async () => {
      const before = new Date(now().getTime() - DESIGN_RESTORE_DAYS * 86_400_000);
      const rows = await db.delete(designs).where(and(isNotNull(designs.deletedAt), lt(designs.deletedAt, before))).returning({ id: designs.id });
      return rows.length;
    }),
  };
}

export type DesignService = ReturnType<typeof createDesignService>;
