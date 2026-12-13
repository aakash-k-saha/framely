import { afterEach, describe, expect, it } from 'vitest';
import { ApiErrorBody, MeResponse, SessionsResponse, SignInResponse, Tokens } from '@framely/shared';
import { accountsApp } from './db';

type Ctx = Awaited<ReturnType<typeof accountsApp>>;
let ctx: Ctx | null = null;
const open = async (o?: Parameters<typeof accountsApp>[0]) => (ctx = await accountsApp(o));
afterEach(async () => { await ctx?.close(); ctx = null; });

const device = { name: 'iPhone 14 Plus', platform: 'ios' as const };
const errorCode = (res: { json: () => unknown }) => ApiErrorBody.parse(res.json()).error.code;

describe('email code sign-in', () => {
  it('emails a 6-digit code and stores only its hash', async () => {
    const c = await open();
    const res = await c.app.inject({ method: 'POST', url: '/auth/email/start', payload: { email: ' Aakash@Example.com ' } });
    expect(res.statusCode).toBe(202);
    expect(c.mails).toHaveLength(1);
    expect(c.mails[0]!.to).toBe('aakash@example.com');
    const code = c.codeFrom(c.mails[0]);
    expect(code).toMatch(/^\d{6}$/);
    const rows = await c.sql`select code_hash from email_codes`;
    expect(rows[0]!.code_hash).not.toContain(code);
  });

  it('signs in with the right code, and the same email reaches the same account', async () => {
    const c = await open();
    const first = await c.signIn('a@example.com');
    const body = SignInResponse.parse(first);
    expect(body.user).toMatchObject({ email: 'a@example.com', status: 'active', signInMethods: ['email'] });
    const again = await c.signIn('A@example.com', 'iPad');
    expect(again.user.id).toBe(first.user.id);
    const [{ n }] = (await c.sql`select count(*)::int as n from user_settings`) as unknown as [{ n: number }];
    expect(n).toBe(1);
  });

  it('counts wrong codes and stops the code after 5', async () => {
    const c = await open();
    await c.app.inject({ method: 'POST', url: '/auth/email/start', payload: { email: 'a@example.com' } });
    const right = c.codeFrom(c.mails[0]);
    const wrong = right === '000000' ? '111111' : '000000';
    const attempt = (code: string) => c.app.inject({ method: 'POST', url: '/auth/email/verify', payload: { email: 'a@example.com', code, device } });
    const r1 = await attempt(wrong);
    expect(ApiErrorBody.parse(r1.json()).error).toMatchObject({ code: 'AUTH_CODE_INVALID', details: { attemptsLeft: 4 } });
    for (let i = 0; i < 3; i++) await attempt(wrong);
    expect(errorCode(await attempt(wrong))).toBe('AUTH_CODE_TOO_MANY_TRIES');
    expect(errorCode(await attempt(right))).toBe('AUTH_CODE_INVALID');
  });

  it('refuses an expired code', async () => {
    let t = new Date('2026-12-13T10:00:00Z');
    const c = await open({ now: () => t });
    await c.app.inject({ method: 'POST', url: '/auth/email/start', payload: { email: 'a@example.com' } });
    t = new Date('2026-12-13T10:11:00Z');
    const res = await c.app.inject({ method: 'POST', url: '/auth/email/verify', payload: { email: 'a@example.com', code: c.codeFrom(c.mails[0]), device } });
    expect(errorCode(res)).toBe('AUTH_CODE_EXPIRED');
  });

  it('allows 5 codes per email per hour', async () => {
    const c = await open();
    for (let i = 0; i < 5; i++) expect((await c.app.inject({ method: 'POST', url: '/auth/email/start', payload: { email: 'a@example.com' } })).statusCode).toBe(202);
    const res = await c.app.inject({ method: 'POST', url: '/auth/email/start', payload: { email: 'a@example.com' } });
    expect(res.statusCode).toBe(429);
    expect(errorCode(res)).toBe('RATE_LIMITED');
  });

  it('rejects a malformed email or code with the fields named', async () => {
    const c = await open();
    const res = await c.app.inject({ method: 'POST', url: '/auth/email/verify', payload: { email: 'nope', code: '12', device } });
    expect(res.statusCode).toBe(400);
    const fields = (ApiErrorBody.parse(res.json()).error.details?.fields as { field: string }[]).map((f) => f.field).sort();
    expect(fields).toEqual(['code', 'email']);
  });
});

describe('Google sign-in', () => {
  it('creates an account from a verified Google email', async () => {
    const c = await open();
    const res = await c.app.inject({ method: 'POST', url: '/auth/google', payload: { idToken: await c.googleToken({ sub: 'g-1', email: 'G@example.com' }), device } });
    expect(res.statusCode).toBe(200);
    expect(SignInResponse.parse(res.json()).user).toMatchObject({ email: 'g@example.com', signInMethods: ['email', 'google'] });
  });

  it('links Google to the account that already has that email', async () => {
    const c = await open();
    const byEmail = await c.signIn('a@example.com');
    const res = await c.app.inject({ method: 'POST', url: '/auth/google', payload: { idToken: await c.googleToken({ sub: 'g-1', email: 'a@example.com' }), device } });
    expect(SignInResponse.parse(res.json()).user.id).toBe(byEmail.user.id);
  });

  it('refuses an unverified email, a token for another app, and a server without Google', async () => {
    const c = await open();
    expect(errorCode(await c.app.inject({ method: 'POST', url: '/auth/google', payload: { idToken: await c.googleToken({ sub: 'g', email: 'a@example.com', email_verified: false }), device } }))).toBe('GOOGLE_EMAIL_NOT_VERIFIED');
    expect(errorCode(await c.app.inject({ method: 'POST', url: '/auth/google', payload: { idToken: await c.googleToken({ sub: 'g', email: 'a@example.com', aud: 'other-app' }), device } }))).toBe('GOOGLE_TOKEN_INVALID');
    await c.close();
    const off = await open({ googleClientIds: [] });
    const res = await off.app.inject({ method: 'POST', url: '/auth/google', payload: { idToken: 'x'.repeat(40), device } });
    expect(res.statusCode).toBe(503);
    expect(errorCode(res)).toBe('GOOGLE_SIGNIN_UNAVAILABLE');
  });
});

describe('sessions', () => {
  it('needs an access token for account routes', async () => {
    const c = await open();
    const res = await c.app.inject({ method: 'GET', url: '/me' });
    expect(res.statusCode).toBe(401);
    expect(errorCode(res)).toBe('AUTH_REQUIRED');
  });

  it('returns the account and settings, and logs the user id on the request line', async () => {
    const c = await open();
    const s = await c.signIn('a@example.com');
    const res = await c.app.inject({ method: 'GET', url: '/me', headers: c.bearer(s.tokens.accessToken) });
    expect(MeResponse.parse(res.json())).toMatchObject({ user: { email: 'a@example.com' }, settings: { theme: null, onboarded: false, recapEnabled: true } });
    const line = c.lines.filter((l) => l.kind === 'request' && l.route === '/me').at(-1);
    expect(line).toMatchObject({ userId: s.user.id, logGroup: 'read', status: 200 });
    const all = JSON.stringify(c.lines);
    expect(all).not.toContain(s.tokens.accessToken);
    expect(all).not.toContain(s.tokens.refreshToken);
  });

  it('expires access tokens after 15 minutes', async () => {
    let t = new Date('2026-12-13T10:00:00Z');
    const c = await open({ now: () => t });
    const s = await c.signIn('a@example.com');
    t = new Date('2026-12-13T10:16:00Z');
    expect(errorCode(await c.app.inject({ method: 'GET', url: '/me', headers: c.bearer(s.tokens.accessToken) }))).toBe('AUTH_EXPIRED');
  });

  it('rotates refresh tokens, and a reused one signs that device out', async () => {
    const c = await open();
    const s = await c.signIn('a@example.com');
    const r1 = await c.app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: s.tokens.refreshToken } });
    const next = Tokens.parse(r1.json());
    expect(next.refreshToken).not.toBe(s.tokens.refreshToken);
    const replay = await c.app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: s.tokens.refreshToken } });
    expect(errorCode(replay)).toBe('AUTH_REVOKED');
    expect(errorCode(await c.app.inject({ method: 'GET', url: '/me', headers: c.bearer(next.accessToken) }))).toBe('AUTH_REVOKED');
    expect(errorCode(await c.app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken: next.refreshToken } }))).toBe('AUTH_REVOKED');
    const audit = await c.sql`select type from audit_events where type = 'refresh_token_reused'`;
    expect(audit).toHaveLength(1);
  });

  it('lists devices and signs one out remotely', async () => {
    const c = await open();
    const phone = await c.signIn('a@example.com', 'iPhone');
    const ipad = await c.signIn('a@example.com', 'iPad');
    const list = SessionsResponse.parse((await c.app.inject({ method: 'GET', url: '/me/sessions', headers: c.bearer(phone.tokens.accessToken) })).json());
    expect(list.sessions.map((s) => [s.deviceName, s.current]).sort()).toEqual([['iPad', false], ['iPhone', true]]);
    const del = await c.app.inject({ method: 'DELETE', url: `/me/sessions/${ipad.sessionId}`, headers: c.bearer(phone.tokens.accessToken) });
    expect(del.statusCode).toBe(204);
    expect(errorCode(await c.app.inject({ method: 'GET', url: '/me', headers: c.bearer(ipad.tokens.accessToken) }))).toBe('AUTH_REVOKED');
    expect(errorCode(await c.app.inject({ method: 'DELETE', url: `/me/sessions/${ipad.sessionId}`, headers: c.bearer(phone.tokens.accessToken) }))).toBe('SESSION_NOT_FOUND');
  });

  it('does not let one account sign out another account\'s device', async () => {
    const c = await open();
    const a = await c.signIn('a@example.com');
    const b = await c.signIn('b@example.com');
    expect(errorCode(await c.app.inject({ method: 'DELETE', url: `/me/sessions/${b.sessionId}`, headers: c.bearer(a.tokens.accessToken) }))).toBe('SESSION_NOT_FOUND');
    expect((await c.app.inject({ method: 'GET', url: '/me', headers: c.bearer(b.tokens.accessToken) })).statusCode).toBe(200);
  });

  it('signs out this device', async () => {
    const c = await open();
    const s = await c.signIn('a@example.com');
    expect((await c.app.inject({ method: 'POST', url: '/auth/signout', headers: c.bearer(s.tokens.accessToken) })).statusCode).toBe(204);
    expect(errorCode(await c.app.inject({ method: 'GET', url: '/me', headers: c.bearer(s.tokens.accessToken) }))).toBe('AUTH_REVOKED');
  });
});

describe('settings', () => {
  it('saves changed settings and refuses an empty change', async () => {
    const c = await open();
    const s = await c.signIn('a@example.com');
    const res = await c.app.inject({ method: 'PATCH', url: '/me/settings', headers: c.bearer(s.tokens.accessToken), payload: { theme: 'dark', onboarded: true } });
    expect(res.json()).toMatchObject({ theme: 'dark', onboarded: true, recapEnabled: true });
    expect(errorCode(await c.app.inject({ method: 'PATCH', url: '/me/settings', headers: c.bearer(s.tokens.accessToken), payload: {} }))).toBe('VALIDATION_FAILED');
  });
});

describe('account deletion', () => {
  it('schedules deletion for 7 days, signs out other devices, can be cancelled', async () => {
    const t = new Date('2026-12-13T10:00:00Z');
    const c = await open({ now: () => t });
    const phone = await c.signIn('a@example.com', 'iPhone');
    const ipad = await c.signIn('a@example.com', 'iPad');
    const res = await c.app.inject({ method: 'POST', url: '/me/deletion', headers: c.bearer(phone.tokens.accessToken) });
    expect(res.json()).toMatchObject({ user: { status: 'deletion_scheduled', deleteAfter: '2026-12-20T10:00:00.000Z' } });
    expect(errorCode(await c.app.inject({ method: 'GET', url: '/me', headers: c.bearer(ipad.tokens.accessToken) }))).toBe('AUTH_REVOKED');
    const cancel = await c.app.inject({ method: 'DELETE', url: '/me/deletion', headers: c.bearer(phone.tokens.accessToken) });
    expect(cancel.json()).toMatchObject({ user: { status: 'active', deleteAfter: null } });
  });

  it('removes the account and its sessions after the grace period, keeping the audit trail', async () => {
    let t = new Date('2026-12-13T10:00:00Z');
    const c = await open({ now: () => t });
    const s = await c.signIn('a@example.com');
    await c.app.inject({ method: 'POST', url: '/me/deletion', headers: c.bearer(s.tokens.accessToken) });
    expect(await c.auth.purgeDeletedAccounts()).toEqual([]);
    t = new Date('2026-12-20T10:01:00Z');
    expect(await c.auth.purgeDeletedAccounts()).toEqual([s.user.id]);
    expect(await c.sql`select id from users`).toHaveLength(0);
    expect(await c.sql`select id from sessions`).toHaveLength(0);
    expect((await c.sql`select type from audit_events where user_id = ${s.user.id}`).map((r) => r.type)).toContain('account_deleted');
  });
});
