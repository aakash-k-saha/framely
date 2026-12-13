import { and, desc, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { DeviceInfo, SignInResponse, User } from '@framely/shared';
import type { Db } from '../db/client';
import { auditEvents, emailCodes, sessions, userSettings, users } from '../db/schema';
import { AppError } from '../errors';
import { timed } from '../timing';
import { keyedHash, normalizeEmail, randomToken, sixDigitCode } from './crypto';
import type { GoogleVerifier } from './google';
import type { Mailer } from './mailer';
import { signAccessToken, verifyAccessToken } from './tokens';

export const CODE_MINUTES = 10;
export const CODE_MAX_ATTEMPTS = 5;
export const CODES_PER_HOUR = 5;
export const SESSION_DAYS = 60;
export const DELETION_GRACE_DAYS = 7;
const LAST_SEEN_EVERY_MS = 5 * 60_000;

type UserRow = typeof users.$inferSelect;
type SessionRow = typeof sessions.$inferSelect;

/** Who made a request, for the audit log. */
export interface RequestMeta {
  requestId: string;
  ip: string;
  userAgent: string | null;
  appVersion: string | null;
}

export interface AuthDeps {
  db: Db;
  mailer: Mailer;
  google: GoogleVerifier;
  secret: string;
  now?: () => Date;
}

const addMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

export function toUser(u: UserRow): User {
  return {
    id: u.id,
    email: u.email,
    status: u.status,
    deleteAfter: u.deleteAfter?.toISOString() ?? null,
    signInMethods: u.googleSub ? ['email', 'google'] : ['email'],
    createdAt: u.createdAt.toISOString(),
  };
}

export function createAuthService(deps: AuthDeps) {
  const { db, mailer, google, secret } = deps;
  const now = deps.now ?? (() => new Date());
  const q = <T>(fn: () => Promise<T>) => timed('db', fn);

  async function audit(type: string, meta: RequestMeta, ids: { userId?: string | null; sessionId?: string | null }, details?: Record<string, unknown>) {
    await q(() =>
      db.insert(auditEvents).values({
        type,
        userId: ids.userId ?? null,
        sessionId: ids.sessionId ?? null,
        requestId: meta.requestId,
        ipHash: keyedHash(secret, 'ip', meta.ip),
        userAgent: meta.userAgent?.slice(0, 256) ?? null,
        details: details ?? null,
      }),
    );
  }

  /** Makes a session for a user who just proved who they are, and the tokens for it. */
  async function openSession(user: UserRow, device: DeviceInfo, meta: RequestMeta, method: 'email' | 'google'): Promise<SignInResponse> {
    const refreshToken = randomToken();
    const t = now();
    const [s] = await q(() =>
      db
        .insert(sessions)
        .values({ userId: user.id, deviceName: device.name, platform: device.platform, appVersion: meta.appVersion, refreshHash: keyedHash(secret, 'refresh', refreshToken), expiresAt: addDays(t, SESSION_DAYS), createdAt: t, lastSeenAt: t })
        .returning(),
    );
    const access = await signAccessToken(secret, { userId: user.id, sessionId: s!.id }, t);
    await audit('sign_in', meta, { userId: user.id, sessionId: s!.id }, { method, device: device.name, platform: device.platform });
    return { user: toUser(user), sessionId: s!.id, tokens: { accessToken: access.token, accessTokenExpiresAt: access.expiresAt.toISOString(), refreshToken } };
  }

  async function findOrCreateUser(email: string): Promise<UserRow> {
    const [created] = await q(() => db.insert(users).values({ email }).onConflictDoNothing({ target: users.email }).returning());
    if (created) {
      await q(() => db.insert(userSettings).values({ userId: created.id }).onConflictDoNothing());
      return created;
    }
    const [existing] = await q(() => db.select().from(users).where(eq(users.email, email)));
    return existing!;
  }

  return {
    /** Writes a security or data event (export, deletion) to the audit log. */
    audit,
    /** Sends a 6-digit code. The answer is the same whether or not an account exists. */
    async startEmail(rawEmail: string, meta: RequestMeta) {
      const email = normalizeEmail(rawEmail);
      const t = now();
      const [{ count }] = (await q(() =>
        db.select({ count: sql<number>`count(*)::int` }).from(emailCodes).where(and(eq(emailCodes.email, email), gt(emailCodes.createdAt, addMinutes(t, -60)))),
      )) as [{ count: number }];
      if (count >= CODES_PER_HOUR) throw new AppError('RATE_LIMITED', { reason: 'Too many codes asked for this email in the last hour.' });

      const code = sixDigitCode();
      const expiresAt = addMinutes(t, CODE_MINUTES);
      // A new code replaces any earlier one for this email.
      await q(() => db.update(emailCodes).set({ consumedAt: t }).where(and(eq(emailCodes.email, email), isNull(emailCodes.consumedAt))));
      await q(() => db.insert(emailCodes).values({ email, codeHash: keyedHash(secret, 'code', `${email}:${code}`), expiresAt, createdAt: t }));
      try {
        await mailer.send({
          to: email,
          subject: `${code} is your Framely sign-in code`,
          text: `Your Framely sign-in code is ${code}.\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email.`,
        });
      } catch (e) {
        throw new AppError('EMAIL_SEND_FAILED', undefined, e);
      }
      await audit('sign_in_code_sent', meta, {}, { emailHash: keyedHash(secret, 'ip', email) });
      return { expiresAt: expiresAt.toISOString() };
    },

    async verifyEmail(rawEmail: string, code: string, device: DeviceInfo, meta: RequestMeta) {
      const email = normalizeEmail(rawEmail);
      const t = now();
      const [row] = await q(() =>
        db.select().from(emailCodes).where(and(eq(emailCodes.email, email), isNull(emailCodes.consumedAt))).orderBy(desc(emailCodes.createdAt)).limit(1),
      );
      if (!row) throw new AppError('AUTH_CODE_INVALID');
      if (row.expiresAt <= t) throw new AppError('AUTH_CODE_EXPIRED');
      if (row.attempts >= CODE_MAX_ATTEMPTS) throw new AppError('AUTH_CODE_TOO_MANY_TRIES');
      if (row.codeHash !== keyedHash(secret, 'code', `${email}:${code}`)) {
        const attempts = row.attempts + 1;
        await q(() => db.update(emailCodes).set({ attempts, ...(attempts >= CODE_MAX_ATTEMPTS ? { consumedAt: t } : {}) }).where(eq(emailCodes.id, row.id)));
        await audit('sign_in_code_wrong', meta, {}, { attempts });
        if (attempts >= CODE_MAX_ATTEMPTS) throw new AppError('AUTH_CODE_TOO_MANY_TRIES');
        throw new AppError('AUTH_CODE_INVALID', { attemptsLeft: CODE_MAX_ATTEMPTS - attempts });
      }
      // Consume it once, even if two requests race.
      const used = await q(() => db.update(emailCodes).set({ consumedAt: t }).where(and(eq(emailCodes.id, row.id), isNull(emailCodes.consumedAt))).returning({ id: emailCodes.id }));
      if (used.length === 0) throw new AppError('AUTH_CODE_INVALID');
      const user = await findOrCreateUser(email);
      return openSession(user, device, meta, 'email');
    },

    async signInWithGoogle(idToken: string, device: DeviceInfo, meta: RequestMeta) {
      const g = await google(idToken);
      if (!g.emailVerified) throw new AppError('GOOGLE_EMAIL_NOT_VERIFIED');
      const email = normalizeEmail(g.email);
      const [bySub] = await q(() => db.select().from(users).where(eq(users.googleSub, g.sub)));
      let user = bySub;
      if (!user) {
        // Same verified email as an existing account: the same person, so link Google to it (D-14).
        const found = await findOrCreateUser(email);
        const [linked] = await q(() => db.update(users).set({ googleSub: g.sub, updatedAt: now() }).where(and(eq(users.id, found.id), isNull(users.googleSub))).returning());
        user = linked ?? found;
      }
      return openSession(user, device, meta, 'google');
    },

    /** Swaps a refresh token for new tokens. Using an old one again signs that device out. */
    async refresh(refreshToken: string, meta: RequestMeta) {
      const hash = keyedHash(secret, 'refresh', refreshToken);
      const t = now();
      const [s] = await q(() => db.select().from(sessions).where(or(eq(sessions.refreshHash, hash), eq(sessions.prevRefreshHash, hash))));
      if (!s) throw new AppError('AUTH_REVOKED');
      if (s.prevRefreshHash === hash && s.refreshHash !== hash) {
        if (!s.revokedAt) {
          await q(() => db.update(sessions).set({ revokedAt: t, revokedReason: 'refresh_token_reused' }).where(eq(sessions.id, s.id)));
          await audit('refresh_token_reused', meta, { userId: s.userId, sessionId: s.id });
        }
        throw new AppError('AUTH_REVOKED');
      }
      if (s.revokedAt) throw new AppError('AUTH_REVOKED');
      if (s.expiresAt <= t) throw new AppError('AUTH_EXPIRED');
      const next = randomToken();
      const rotated = await q(() =>
        db
          .update(sessions)
          .set({ refreshHash: keyedHash(secret, 'refresh', next), prevRefreshHash: hash, lastSeenAt: t, expiresAt: addDays(t, SESSION_DAYS), appVersion: meta.appVersion ?? s.appVersion })
          .where(and(eq(sessions.id, s.id), eq(sessions.refreshHash, hash)))
          .returning({ id: sessions.id }),
      );
      if (rotated.length === 0) throw new AppError('AUTH_REVOKED');
      const access = await signAccessToken(secret, { userId: s.userId, sessionId: s.id }, t);
      return { accessToken: access.token, accessTokenExpiresAt: access.expiresAt.toISOString(), refreshToken: next };
    },

    /** Checks an access token and that its session is still signed in. */
    async authenticate(header: string | undefined): Promise<{ user: UserRow; session: SessionRow }> {
      if (!header?.startsWith('Bearer ')) throw new AppError('AUTH_REQUIRED');
      const t = now();
      const claims = await verifyAccessToken(secret, header.slice(7).trim(), t);
      const [row] = await q(() => db.select({ s: sessions, u: users }).from(sessions).innerJoin(users, eq(users.id, sessions.userId)).where(eq(sessions.id, claims.sessionId)));
      if (!row || row.u.id !== claims.userId || row.s.revokedAt) throw new AppError('AUTH_REVOKED');
      if (row.s.expiresAt <= t) throw new AppError('AUTH_EXPIRED');
      if (t.getTime() - row.s.lastSeenAt.getTime() > LAST_SEEN_EVERY_MS) {
        await q(() => db.update(sessions).set({ lastSeenAt: t }).where(eq(sessions.id, row.s.id)));
      }
      return { user: row.u, session: row.s };
    },

    async listSessions(userId: string) {
      return q(() => db.select().from(sessions).where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, now()))).orderBy(desc(sessions.lastSeenAt)));
    },

    async revokeSession(userId: string, sessionId: string, reason: 'signed_out' | 'signed_out_remotely', meta: RequestMeta, bySessionId: string) {
      const done = await q(() =>
        db
          .update(sessions)
          .set({ revokedAt: now(), revokedReason: reason })
          .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId), isNull(sessions.revokedAt)))
          .returning({ id: sessions.id }),
      );
      if (done.length === 0) throw new AppError('SESSION_NOT_FOUND');
      await audit(reason === 'signed_out' ? 'sign_out' : 'session_revoked', meta, { userId, sessionId: bySessionId }, { revokedSessionId: sessionId });
    },

    /** Schedules deletion in 7 days and signs out every other device. */
    async requestDeletion(user: UserRow, currentSessionId: string, meta: RequestMeta) {
      const t = now();
      const [u] = await q(() =>
        db.update(users).set({ status: 'deletion_scheduled', deletionRequestedAt: t, deleteAfter: addDays(t, DELETION_GRACE_DAYS), updatedAt: t }).where(eq(users.id, user.id)).returning(),
      );
      await q(() =>
        db
          .update(sessions)
          .set({ revokedAt: t, revokedReason: 'account_deletion' })
          .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt), sql`${sessions.id} <> ${currentSessionId}`)),
      );
      await audit('account_deletion_requested', meta, { userId: user.id, sessionId: currentSessionId }, { deleteAfter: u!.deleteAfter!.toISOString() });
      return u!;
    },

    async cancelDeletion(user: UserRow, currentSessionId: string, meta: RequestMeta) {
      const [u] = await q(() => db.update(users).set({ status: 'active', deletionRequestedAt: null, deleteAfter: null, updatedAt: now() }).where(eq(users.id, user.id)).returning());
      await audit('account_deletion_cancelled', meta, { userId: user.id, sessionId: currentSessionId });
      return u!;
    },

    /**
     * Removes accounts whose grace period has passed, with everything they own. Run by a scheduled job.
     * removeFiles deletes their files in storage first (the database rows go with the account).
     */
    async purgeDeletedAccounts(removeFiles: (userIds: string[]) => Promise<unknown> = async () => {}) {
      const t = now();
      const due = await q(() => db.select({ id: users.id }).from(users).where(and(eq(users.status, 'deletion_scheduled'), lt(users.deleteAfter, t))));
      if (!due.length) return [];
      await removeFiles(due.map((u) => u.id));
      const gone = await q(() => db.delete(users).where(and(inArray(users.id, due.map((u) => u.id)), eq(users.status, 'deletion_scheduled'))).returning({ id: users.id }));
      if (gone.length) await q(() => db.insert(auditEvents).values(gone.map((g) => ({ type: 'account_deleted', userId: g.id }))));
      return gone.map((g) => g.id);
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
