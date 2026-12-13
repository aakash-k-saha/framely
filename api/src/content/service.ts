import { createHash } from 'node:crypto';
import { desc } from 'drizzle-orm';
import { compareVersions, ContentBody, ContentRelease, type ContentBody as Body, type ContentRelease as Release } from '@framely/shared';
import type { Db } from '../db/client';
import { contentReleases } from '../db/schema';
import { AppError } from '../errors';
import type { Storage } from '../storage';
import { resolveFiles } from './files';

/** Stable JSON (sorted keys), so the same content always has the same digest. */
function canonical(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonical((v as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(v);
}

export function createContentService({ db }: { db: Db }) {
  async function latest(): Promise<Release | null> {
    const [row] = await db.select().from(contentReleases).orderBy(desc(contentReleases.version)).limit(1);
    if (!row) return null;
    const r = ContentRelease.safeParse({ ...(row.body as object), version: row.version, minAppVersion: row.minAppVersion, publishedAt: row.publishedAt.toISOString() });
    // A release published before the API learned new fields: the next publish replaces it.
    if (!r.success) throw new AppError('CONTENT_UNAVAILABLE', { reason: `Content release ${row.version} is older than this API; publish the content again.` }, r.error);
    return r.data;
  }

  return {
    latest,

    /** The current release for an app of this version (PRD 7.4). */
    async current(appVersion: string | undefined): Promise<Release> {
      const r = await latest();
      if (!r) throw new AppError('CONTENT_UNAVAILABLE', { reason: 'No content release has been published.' });
      if (!appVersion || !/^\d+\.\d+\.\d+$/.test(appVersion)) throw new AppError('VALIDATION_FAILED', { reason: 'The app version header is missing.' });
      if (compareVersions(appVersion, r.minAppVersion) < 0) throw new AppError('CONTENT_NEEDS_UPDATE', { appVersion, minAppVersion: r.minAppVersion });
      return r;
    },

    /**
     * Checks the content and publishes it as a new version. Content identical to the current release is
     * not published again: the current version is returned with `published: false`.
     */
    async publish(body: unknown, minAppVersion: string, notes?: string): Promise<{ version: number; published: boolean }> {
      const checked = ContentBody.parse(body);
      if (!/^\d+\.\d+\.\d+$/.test(minAppVersion)) throw new Error(`minAppVersion must be x.y.z, got ${minAppVersion}`);
      const ids = new Set<string>();
      for (const t of [...checked.templates, ...checked.packs.flatMap((p) => p.templates)]) {
        if (ids.has(t.id)) throw new Error(`Template id ${t.id} is used twice`);
        ids.add(t.id);
      }
      const digest = createHash('sha256').update(canonical({ body: checked, minAppVersion })).digest('hex');
      const [last] = await db.select({ version: contentReleases.version, digest: contentReleases.digest }).from(contentReleases).orderBy(desc(contentReleases.version)).limit(1);
      if (last?.digest === digest) return { version: last.version, published: false };
      const [row] = await db.insert(contentReleases).values({ minAppVersion, digest, body: checked, notes }).returning({ version: contentReleases.version });
      if (!row) throw new Error('The release was not written.');
      return { version: row.version, published: true };
    },
  };
}

export type ContentService = ReturnType<typeof createContentService>;

/** Storage key of a published content file. */
export const contentFileKey = (name: string) => `content/${name}`;

/**
 * Publishes source content (files named by path under api/content/assets): uploads each picture and
 * font under the hash of its bytes, then publishes the release. Files go up first, so a release never
 * names a file storage doesn't have.
 */
export async function publishSource(deps: { releases: ContentService; storage: Pick<Storage, 'put'> }, source: Body, minAppVersion: string, notes?: string) {
  const { body, files } = resolveFiles(source);
  for (const f of files) await deps.storage.put(contentFileKey(f.name), f.bytes, f.contentType);
  return deps.releases.publish(body, minAppVersion, notes);
}
