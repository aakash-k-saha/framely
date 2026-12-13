import { beforeEach, describe, expect, it, vi } from 'vitest';

// The client's native pieces, replaced so it runs in Node.
const keychain = new Map<string, string>();
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-device', () => ({ modelName: 'iPhone 14 Plus', deviceName: null }));
vi.mock('../secureStore', () => ({
  secureGet: async (k: string) => keychain.get(k) ?? null,
  secureSet: async (k: string, v: string) => { keychain.set(k, v); },
  secureDelete: async (k: string) => { keychain.delete(k); },
}));

type Call = { method: string; path: string; headers: Record<string, string>; body: unknown };
let calls: Call[] = [];
let handler: (c: Call) => { status: number; body?: unknown } | 'offline';

const errorBody = (code: string, action = 'sign_in') => ({ error: { code, title: `t ${code}`, message: `m ${code}`, action, retryable: false, requestId: 'req_server' } });
const tokens = (n: number) => ({ accessToken: `access-${n}`, accessTokenExpiresAt: '2026-12-13T10:15:00.000Z', refreshToken: `refresh-${n}` });

async function load() {
  vi.resetModules();
  process.env.EXPO_PUBLIC_API_URL = 'http://api.test/';
  return { client: await import('../client'), account: await import('../account'), errors: await import('../errors') };
}

beforeEach(() => {
  keychain.clear();
  calls = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const call = { method: init.method ?? 'GET', path: url.replace('http://api.test', ''), headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : undefined };
    calls.push(call);
    const r = handler(call);
    if (r === 'offline') throw new TypeError('Network request failed');
    return new Response(r.body === undefined ? null : JSON.stringify(r.body), { status: r.status, headers: { 'x-request-id': 'req_server' } });
  });
});

describe('api client', () => {
  it('sends the request id, device id and app version, and keeps the device id', async () => {
    const { client } = await load();
    handler = () => ({ status: 202, body: { expiresAt: '2026-12-13T10:10:00.000Z' } });
    await client.api('POST', '/auth/email/start', { body: { email: 'a@example.com' }, auth: false });
    await client.api('POST', '/auth/email/start', { body: { email: 'a@example.com' }, auth: false });
    const [a, b] = calls;
    expect(a!.headers['x-request-id']).toMatch(/^req_/);
    expect(a!.headers['x-request-id']).not.toBe(b!.headers['x-request-id']);
    expect(a!.headers['x-device-id']).toBe(b!.headers['x-device-id']);
    expect(keychain.get('framely.deviceId')).toBe(a!.headers['x-device-id']);
    expect(a!.headers['x-app-version']).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('reports no connection as NETWORK_OFFLINE with the catalogue wording', async () => {
    const { client, errors } = await load();
    handler = () => 'offline';
    const e = await client.api('GET', '/me', { auth: false }).catch((x) => x);
    expect(errors.isApiError(e)).toBe(true);
    expect(e).toMatchObject({ code: 'NETWORK_OFFLINE', title: "You're offline", action: 'retry' });
  });

  it("keeps the server's wording, even for a code this build doesn't know", async () => {
    const { client } = await load();
    handler = () => ({ status: 409, body: errorBody('SOMETHING_NEW', 'retry') });
    const e = await client.api('GET', '/x', { auth: false }).catch((x) => x);
    expect(e).toMatchObject({ code: 'SOMETHING_NEW', title: 't SOMETHING_NEW', message: 'm SOMETHING_NEW', status: 409, requestId: 'req_server' });
  });

  it('refreshes once when the access token expired, then repeats the call', async () => {
    const { client } = await load();
    await client.saveTokens(tokens(1));
    handler = (c) => {
      if (c.path === '/auth/refresh') return { status: 200, body: tokens(2) };
      return c.headers.authorization === 'Bearer access-1' ? { status: 401, body: errorBody('AUTH_EXPIRED') } : { status: 204 };
    };
    await client.api('DELETE', '/me/sessions/abc');
    expect(calls.map((c) => c.path)).toEqual(['/me/sessions/abc', '/auth/refresh', '/me/sessions/abc']);
    expect(calls[1]!.body).toEqual({ refreshToken: 'refresh-1' });
    expect(keychain.get('framely.refreshToken')).toBe('refresh-2');
  });

  it('shares one refresh between calls made together', async () => {
    const { client } = await load();
    keychain.set('framely.refreshToken', 'refresh-1');
    handler = (c) => (c.path === '/auth/refresh' ? { status: 200, body: tokens(2) } : { status: 204 });
    await Promise.all([client.api('POST', '/a'), client.api('POST', '/b'), client.api('POST', '/c')]);
    expect(calls.filter((c) => c.path === '/auth/refresh')).toHaveLength(1);
  });
});

describe('account', () => {
  const me = { user: { id: '6f1c1b1e-6a3b-4f7e-9d7e-1f2a3b4c5d6e', email: 'a@example.com', status: 'active', deleteAfter: null, signInMethods: ['email'], createdAt: '2026-12-13T10:00:00.000Z' },
    settings: { theme: null, onboarded: false, recapEnabled: true, recapLastMonth: null, recapDesignId: null, recapHidden: false } };

  it('shows sign-in on a phone with no sign-in, without calling the server', async () => {
    const { account } = await load();
    handler = () => ({ status: 500 });
    await account.loadAccount();
    expect(account.getAccount()).toEqual({ status: 'signedOut', reason: null });
    expect(calls).toHaveLength(0);
  });

  it('signs in with an email code and loads the account', async () => {
    const { account } = await load();
    handler = (c) => (c.path === '/auth/email/verify' ? { status: 200, body: { user: me.user, sessionId: '0d9f4a52-2f0b-4c1e-8f3a-5b6c7d8e9f01', tokens: tokens(1) } } : { status: 200, body: me });
    await account.verifyEmailCode('a@example.com', '123456');
    expect(calls[0]!.body).toEqual({ email: 'a@example.com', code: '123456', device: { name: 'iPhone 14 Plus', platform: 'ios' } });
    expect(account.getAccount()).toMatchObject({ status: 'signedIn', user: { email: 'a@example.com' } });
    expect(keychain.get('framely.refreshToken')).toBe('refresh-1');
  });

  it('keeps the sign-in and offers a retry when the server is unreachable at launch', async () => {
    const { account } = await load();
    keychain.set('framely.refreshToken', 'refresh-1');
    handler = () => 'offline';
    await account.loadAccount();
    expect(account.getAccount()).toMatchObject({ status: 'unreachable', error: { code: 'NETWORK_OFFLINE' } });
    expect(keychain.get('framely.refreshToken')).toBe('refresh-1');
  });

  it('returns to sign-in, with the reason, when this device was signed out elsewhere', async () => {
    const { account } = await load();
    keychain.set('framely.refreshToken', 'refresh-1');
    handler = () => ({ status: 401, body: errorBody('AUTH_REVOKED') });
    await account.loadAccount();
    expect(account.getAccount()).toMatchObject({ status: 'signedOut', reason: { code: 'AUTH_REVOKED' } });
    expect(keychain.has('framely.refreshToken')).toBe(false);
  });

  it('puts a setting back when the server does not save it', async () => {
    const { account } = await load();
    keychain.set('framely.refreshToken', 'refresh-1');
    handler = (c) => (c.path === '/auth/refresh' ? { status: 200, body: tokens(2) } : c.method === 'PATCH' ? { status: 503, body: errorBody('SERVICE_UNAVAILABLE', 'retry') } : { status: 200, body: me });
    await account.loadAccount();
    const failed = account.updateSettings({ theme: 'dark' });
    expect(account.getAccount()).toMatchObject({ settings: { theme: 'dark' } });
    await expect(failed).rejects.toMatchObject({ code: 'SERVICE_UNAVAILABLE' });
    expect(account.getAccount()).toMatchObject({ settings: { theme: null } });
  });
});
