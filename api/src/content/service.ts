import { createHash } from 'node:crypto';
import { desc } from 'drizzle-orm';
import { compareVersions, ContentBody, ContentRelease, type ContentRelease as Release } from '@framely/shared';
import type { Db } from '../db/client';
import { contentReleases } from '../db/schema';
import { AppError } from '../errors';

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
    return ContentRelease.parse({ ...(row.body as object), version: row.version, minAppVersion: row.minAppVersion, publishedAt: row.publishedAt.toISOString() });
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
