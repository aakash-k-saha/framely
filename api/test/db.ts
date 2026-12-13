import { generateKeyPair, SignJWT, exportJWK, createLocalJWKSet, type JWK } from 'jose';
import { buildApp } from '../src/app';
import { createGoogleVerifier } from '../src/auth/google';
import type { Mail } from '../src/auth/mailer';
import { createAuthService } from '../src/auth/service';
import { createDb, runMigrations } from '../src/db/client';
import { okCheck } from './helpers';
import { Writable } from 'node:stream';
import { CreateBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { createAiRunService } from '../src/ai/service';
import { createContentService } from '../src/content/service';
import { createDesignService } from '../src/designs/service';
import { createEvents } from '../src/events';
import { createPhotoService } from '../src/photos/service';
import { createStorage } from '../src/storage';

/**
 * Tests that need Postgres use TEST_DATABASE_URL (CI starts a Postgres service; locally point
 * it at any empty database). Every table is emptied before each test.
 */
export const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? 'postgres://framely:framely-local@localhost:5432/framely_test';
export const GOOGLE_CLIENT = 'test-client.apps.googleusercontent.com';

/** Photo tests use a real S3 API: the Compose SeaweedFS by default (CI starts one too), bucket framely-test. */
export const TEST_S3 = {
  endpoint: process.env.TEST_S3_ENDPOINT ?? 'http://localhost:5482',
  publicEndpoint: process.env.TEST_S3_ENDPOINT ?? 'http://localhost:5482',
  region: 'ap-south-1',
  bucket: 'framely-test',
  accessKeyId: 'framely',
  secretAccessKey: 'framely-local-secret',
  forcePathStyle: true,
};
let bucketReady = false;

let migrated = false;

export async function accountsApp(opts: { now?: () => Date; googleClientIds?: string[]; eventsStreamMs?: number } = {}) {
  if (!migrated) {
    await runMigrations(TEST_DB_URL);
    migrated = true;
  }
  const { db, sql } = createDb(TEST_DB_URL);
  // Requests run as framely_app under row-level security, as in production; `sql` (the owner) checks results.
  const { db: appDb, sql: appSql } = createDb(TEST_DB_URL, { as: 'app', max: 4 });
  await sql`truncate users, sessions, email_codes, user_settings, audit_events, designs, photos, photo_variants, photo_annotations, ai_runs, content_releases restart identity cascade`;
  if (!bucketReady) {
    const s3 = new S3Client({ endpoint: TEST_S3.endpoint, region: TEST_S3.region, forcePathStyle: true, credentials: { accessKeyId: TEST_S3.accessKeyId, secretAccessKey: TEST_S3.secretAccessKey } });
    await s3.send(new CreateBucketCommand({ Bucket: TEST_S3.bucket })).catch((e: { name?: string }) => {
      if (e.name !== 'BucketAlreadyOwnedByYou' && e.name !== 'BucketAlreadyExists') throw e;
    });
    s3.destroy();
    bucketReady = true;
  }
  const events = await createEvents(sql);
  const storage = createStorage(TEST_S3);
  const queued: string[] = [];
  const designs = createDesignService({ db: appDb, systemDb: db, events, now: opts.now });
  const photos = createPhotoService({ db: appDb, systemDb: db, storage, events, enqueue: async (id) => void queued.push(id), now: opts.now });
  const releases = createContentService({ db });
  const aiRuns = createAiRunService({ db: appDb, systemDb: db, now: opts.now });
  const mails: Mail[] = [];
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'RS256' };
  const auth = createAuthService({
    db,
    mailer: { send: async (m) => void mails.push(m) },
    google: createGoogleVerifier(opts.googleClientIds ?? [GOOGLE_CLIENT], createLocalJWKSet({ keys: [jwk] })),
    secret: 's'.repeat(40),
    now: opts.now,
  });
  const lines: Record<string, unknown>[] = [];
  const logStream = new Writable({ write(c, _e, cb) { for (const l of String(c).split('\n')) if (l.trim()) lines.push(JSON.parse(l)); cb(); } });
  const app = await buildApp({ version: '1.0.0', env: 'test', logLevel: 'info', checks: [okCheck('database')], accounts: { auth, db }, content: { designs, photos, events, storage, aiRuns, appDb, eventsStreamMs: opts.eventsStreamMs }, releases: { service: releases, storage }, logStream });

  /** A Google ID token signed by the test key, as Google would sign one. */
  const googleToken = (claims: { sub: string; email: string; email_verified?: boolean; aud?: string }) =>
    new SignJWT({ email: claims.email, email_verified: claims.email_verified ?? true })
      .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
      .setSubject(claims.sub)
      .setIssuer('https://accounts.google.com')
      .setAudience(claims.aud ?? GOOGLE_CLIENT)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);

  const codeFrom = (m: Mail | undefined) => m?.subject.match(/^(\d{6})/)?.[1] ?? '';

  /** Signs in by email code and returns the response body. */
  async function signIn(email: string, deviceName = 'iPhone 14 Plus') {
    await app.inject({ method: 'POST', url: '/auth/email/start', payload: { email } });
    const res = await app.inject({ method: 'POST', url: '/auth/email/verify', payload: { email, code: codeFrom(mails.at(-1)), device: { name: deviceName, platform: 'ios' } } });
    if (res.statusCode !== 200) throw new Error(`sign-in failed: ${res.body}`);
    return res.json() as { user: { id: string; email: string }; sessionId: string; tokens: { accessToken: string; refreshToken: string } };
  }

  return {
    app,
    db,
    sql,
    appDb,
    auth,
    designs,
    releases,
    aiRuns,
    photos,
    events,
    storage,
    queued,
    mails,
    lines,
    googleToken,
    codeFrom,
    signIn,
    bearer: (token: string) => ({ authorization: `Bearer ${token}` }),
    async close() {
      await app.close();
      await events.close();
      storage.destroy();
      await sql.end({ timeout: 5 });
      await appSql.end({ timeout: 5 });
    },
  };
}
