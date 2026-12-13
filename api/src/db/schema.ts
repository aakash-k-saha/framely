import { sql } from 'drizzle-orm';
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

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
