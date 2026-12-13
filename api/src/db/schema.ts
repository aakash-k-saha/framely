import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });
const created = () => ts('created_at').notNull().defaultNow();

/** One row per person. Email is stored lower-case and is how sign-in methods meet (D-14). */
export const users = pgTable('users', {
  id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
  email: text('email').notNull().unique(),
  googleSub: text('google_sub').unique(),
  status: text('status', { enum: ['active', 'deletion_scheduled'] }).notNull().default('active'),
  deletionRequestedAt: ts('deletion_requested_at'),
  deleteAfter: ts('delete_after'),
  createdAt: created(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** One row per signed-in device. Only hashes of refresh tokens are stored. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    deviceName: text('device_name').notNull(),
    platform: text('platform').notNull(),
    appVersion: text('app_version'),
    refreshHash: text('refresh_hash').notNull().unique(),
    /** The hash before the last rotation: seeing it again means a stolen or replayed token. */
    prevRefreshHash: text('prev_refresh_hash').unique(),
    createdAt: created(),
    lastSeenAt: ts('last_seen_at').notNull().defaultNow(),
    expiresAt: ts('expires_at').notNull(),
    revokedAt: ts('revoked_at'),
    revokedReason: text('revoked_reason'),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

/** Sign-in codes sent by email. Only an HMAC of the code is kept. */
export const emailCodes = pgTable(
  'email_codes',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    email: text('email').notNull(),
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: ts('expires_at').notNull(),
    consumedAt: ts('consumed_at'),
    createdAt: created(),
  },
  (t) => [index('email_codes_email_idx').on(t.email, t.createdAt)],
);

/** The settings today kept in prefs.json on the phone (moved here in milestone 4). */
export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  theme: text('theme', { enum: ['light', 'dark'] }),
  onboarded: boolean('onboarded').notNull().default(false),
  recapEnabled: boolean('recap_enabled').notNull().default(true),
  recapLastMonth: text('recap_last_month'),
  recapDesignId: uuid('recap_design_id'),
  recapHidden: boolean('recap_hidden').notNull().default(false),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** Security events, kept for 1 year (PRD 7.6). No foreign key, so a deleted account's history stays. */
export const auditEvents = pgTable(
  'audit_events',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id'),
    sessionId: uuid('session_id'),
    type: text('type').notNull(),
    requestId: text('request_id'),
    ipHash: text('ip_hash'),
    userAgent: text('user_agent'),
    details: jsonb('details').$type<Record<string, unknown>>(),
    createdAt: created(),
  },
  (t) => [index('audit_events_user_idx').on(t.userId, t.createdAt)],
);

/**
 * A design (PRD 7.2). The frames are one JSON value, saved whole. `version` goes up by one with
 * every save; a save names the version it started from, so two devices can't overwrite each
 * other (DESIGN_CHANGED_ELSEWHERE). A deleted design keeps its row for 30 days so it can be restored.
 */
export const designs = pgTable(
  'designs',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    background: text('background').notNull(),
    slides: integer('slides'),
    post: jsonb('post').$type<{ caption: string; hashtags: string[] } | null>(),
    frames: jsonb('frames').$type<unknown[]>().notNull(),
    version: integer('version').notNull().default(1),
    createdAt: created(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [index('designs_owner_idx').on(t.ownerId, t.updatedAt)],
);

/**
 * A photo's original as uploaded (PRD 7.3). Uploads go straight to storage; the API only signs
 * them and records the result. Metadata, location included, stays in the stored original (D-7).
 */
export const photos = pgTable(
  'photos',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    status: text('status', { enum: ['uploading', 'processing', 'ready', 'failed'] }).notNull().default('uploading'),
    /** Where the original sits in the bucket: `<owner>/<photo>/original`. */
    storageKey: text('storage_key').notNull(),
    /** The S3 multipart upload, while it is open. */
    uploadId: text('upload_id'),
    /** What the phone said it is sending, checked against the stored bytes. */
    declaredType: text('declared_type').notNull(),
    declaredBytes: integer('declared_bytes').notNull(),
    /** What the server found in the bytes. */
    contentType: text('content_type'),
    bytes: integer('bytes'),
    width: integer('width'),
    height: integer('height'),
    failureCode: text('failure_code'),
    createdAt: created(),
    updatedAt: ts('updated_at').notNull().defaultNow(),
    deletedAt: ts('deleted_at'),
  },
  (t) => [index('photos_owner_idx').on(t.ownerId, t.createdAt)],
);

/** The sizes the server makes of each photo: thumb 384, preview 1440, large 4096, and the original. */
export const photoVariants = pgTable(
  'photo_variants',
  {
    photoId: uuid('photo_id').notNull().references(() => photos.id, { onDelete: 'cascade' }),
    size: text('size', { enum: ['thumb', 'preview', 'large', 'original'] }).notNull(),
    storageKey: text('storage_key').notNull(),
    contentType: text('content_type').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    bytes: integer('bytes').notNull(),
    createdAt: created(),
  },
  (t) => [primaryKey({ columns: [t.photoId, t.size] })],
);

/**
 * Content releases (PRD 7.4): each publish is a new version; the newest is the current one. The body is
 * checked against `ContentBody` (@framely/shared) before it is written. `digest` lets a publish of
 * unchanged content be skipped.
 */
export const contentReleases = pgTable('content_releases', {
  version: integer('version').primaryKey().generatedAlwaysAsIdentity(),
  minAppVersion: text('min_app_version').notNull(),
  digest: text('digest').notNull(),
  body: jsonb('body').notNull(),
  notes: text('notes'),
  publishedAt: ts('published_at').notNull().defaultNow(),
});

/** What the on-device AI read in a photo (PRD 5.7), saved once so other devices don't read it again. */
export const photoAnnotations = pgTable('photo_annotations', {
  photoId: uuid('photo_id').primaryKey().references(() => photos.id, { onDelete: 'cascade' }),
  description: text('description').notNull(),
  tags: jsonb('tags').$type<string[]>().notNull(),
  /** The model that wrote it. */
  model: text('model').notNull(),
  createdAt: created(),
  updatedAt: ts('updated_at').notNull().defaultNow(),
});

/** One row per AI request the app made (PRD 7.2, 7.6): never the prompt or the reply. */
export const aiRuns = pgTable(
  'ai_runs',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    deviceId: text('device_id'),
    task: text('task', { enum: ['parse_commands', 'describe_photo', 'write_caption', 'plan_design'] }).notNull(),
    model: text('model').notNull(),
    /** The content release whose prompts and settings were used. */
    contentVersion: integer('content_version').notNull(),
    ms: integer('ms').notNull(),
    promptTokens: integer('prompt_tokens'),
    replyTokens: integer('reply_tokens'),
    outcome: text('outcome', { enum: ['ok', 'error'] }).notNull(),
    errorCode: text('error_code'),
    ranAt: ts('ran_at').notNull(),
    createdAt: created(),
  },
  (t) => [index('ai_runs_user_idx').on(t.userId, t.ranAt)],
);
