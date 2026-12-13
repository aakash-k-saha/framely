import { beforeEach, describe, expect, it, vi } from 'vitest';

// The client's native pieces, replaced so it runs in Node.
const keychain = new Map<string, string>();
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-device', () => ({ modelName: 'iPhone 14 Plus', deviceName: null }));
vi.mock('expo/fetch', () => ({ fetch: (...a: Parameters<typeof fetch>) => fetch(...a) }));
vi.mock('../crash', () => ({ setCrashUser: () => {} }));
const files = new Map<string, Uint8Array>();
const cache = new Map<string, string>();
vi.mock('../photoFiles', () => ({
  fileSize: (uri: string) => files.get(uri)!.length,
  prepareFile: async () => {},
  readPart: async (uri: string, o: number, n: number) => files.get(uri)!.subarray(o, o + n),
  cachedUri: (k: string) => cache.get(k) ?? null,
  download: async (url: string, k: string) => { cache.set(k, `file:///cache/${k}`); return `file:///cache/${k}`; },
  clearCache: () => cache.clear(),
}));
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
  return { client: await import('../client'), account: await import('../account'), errors: await import('../errors'), designs: await import('../designs') };
}

beforeEach(() => {
  keychain.clear();
  files.clear();
  cache.clear();
  calls = [];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    const raw = init.body;
    const body = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const call = { method: init.method ?? 'GET', path: url.replace('http://api.test', ''), headers: (init.headers ?? {}) as Record<string, string>, body };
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

describe('designs', () => {
  const design = (over: Record<string, unknown> = {}) => ({
    id: '6f1c1b1e-6a3b-4f7e-9d7e-1f2a3b4c5d6e', name: 'Beach', width: 1080, height: 1350, background: '#fff', slides: null, post: null,
    frames: [], version: 1, createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z', deletedAt: null, ...over,
  });
  const project = (over: Record<string, unknown> = {}) => ({ id: '6f1c1b1e-6a3b-4f7e-9d7e-1f2a3b4c5d6e', name: 'Beach', width: 1080, height: 1350, background: '#fff', frames: [], ...over });
  const photoId = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';

  it('loads the list with each photo from the cache, and sends nothing when nothing changed', async () => {
    const { client, designs } = await load();
    await client.saveTokens(tokens(1));
    const frames = [{ id: 'f1', x: 0, y: 0, width: 100, height: 100, rotation: 0, photo: { photoId, width: 400, height: 300 } }];
    handler = (c) => {
      if (c.path === '/designs') return { status: 200, body: { designs: [design({ frames })] } };
      if (c.path === `/photos/${photoId}`) return { status: 200, body: { id: photoId, status: 'ready', contentType: 'image/jpeg', width: 400, height: 300, bytes: 10, failureCode: null, annotation: null, createdAt: '2026-12-13T10:00:00.000Z', sizes: { thumb: { url: 'http://s3.test/t', width: 384, height: 288, bytes: 5, expiresAt: '2026-12-13T10:05:00.000Z' }, preview: { url: 'http://s3.test/p', width: 400, height: 300, bytes: 10, expiresAt: '2026-12-13T10:05:00.000Z' } } } };
      return { status: 500 };
    };
    const list = await designs.loadDesigns((e) => { throw e; });
    // Home gets the small size; the preview comes when the design is opened.
    expect(list[0]!.frames[0]!.photo).toMatchObject({ id: photoId, uri: '', thumbUri: `file:///cache/${photoId}-thumb.jpg` });
    expect(await designs.loadPreviews(list[0]!, (e) => { throw e; })).toEqual({ [photoId]: `file:///cache/${photoId}-preview.jpg` });
    calls = [];
    await designs.syncDesigns(list, (e) => { throw e; });
    expect(calls).toEqual([]);
  });

  it('uploads a picked photo in parts, then saves the design with its id and the known version', async () => {
    const { client, designs } = await load();
    await client.saveTokens(tokens(1));
    files.set('file:///picked/IMG_1.HEIC', new Uint8Array(9 * 1024 * 1024));
    const puts: number[] = [];
    let stored: { partNumber: number; etag: string; bytes: number }[] = [];
    handler = (c) => {
      if (c.path === '/designs') return { status: 200, body: { designs: [design()] } };
      if (c.path === '/photos' && c.method === 'POST') return { status: 201, body: { photo: { id: photoId, status: 'uploading', contentType: null, width: null, height: null, bytes: null, failureCode: null, annotation: null, sizes: {}, createdAt: '2026-12-13T10:00:00.000Z' }, partBytes: 8 * 1024 * 1024, partCount: 2 } };
      if (c.path === `/photos/${photoId}/parts` && c.method === 'GET') return { status: 200, body: { parts: stored } };
      if (c.path === `/photos/${photoId}/parts`) return { status: 200, body: { links: (c.body as { partNumbers: number[] }).partNumbers.map((n) => ({ partNumber: n, url: `http://s3.test/part${n}`, expiresAt: '2026-12-13T10:15:00.000Z' })) } };
      if (c.path.startsWith('http://s3.test/part')) { const n = Number(c.path.slice(-1)); puts.push((c.body as Uint8Array).length); stored = [...stored, { partNumber: n, etag: `"e${n}"`, bytes: (c.body as Uint8Array).length }]; return { status: 200 }; }
      if (c.path === `/photos/${photoId}/complete`) return { status: 200, body: { id: photoId, status: 'processing', contentType: null, width: null, height: null, bytes: null, failureCode: null, annotation: null, sizes: {}, createdAt: '2026-12-13T10:00:00.000Z' } };
      if (c.method === 'PUT' && c.path.startsWith('/designs/')) return { status: 200, body: design({ version: 2 }) };
      return { status: 500 };
    };
    await designs.loadDesigns((e) => { throw e; });
    const p = project({ frames: [{ id: 'f1', x: 0, y: 0, width: 100, height: 100, rotation: 0, photo: { uri: 'file:///picked/IMG_1.HEIC', width: 4032, height: 3024 } }] });
    await designs.syncDesigns([p as never], (e) => { throw e; });
    expect(calls.find((c) => c.path === '/photos')!.body).toEqual({ contentType: 'image/heic', bytes: 9 * 1024 * 1024 });
    expect(puts).toEqual([8 * 1024 * 1024, 1024 * 1024]);
    expect(calls.find((c) => c.path.endsWith('/complete'))!.body).toEqual({ parts: [{ partNumber: 1, etag: '"e1"' }, { partNumber: 2, etag: '"e2"' }] });
    const save = calls.find((c) => c.method === 'PUT' && c.path.startsWith('/designs/'))!;
    expect(save.body).toMatchObject({ baseVersion: 1, design: { frames: [{ photo: { photoId, width: 4032, height: 3024 } }] } });
    expect(designs.knownVersion(p.id)).toBe(2);
  });

  it('creates a new design with version 0, deletes a removed one, and reports a conflict without retrying', async () => {
    const { client, designs } = await load();
    await client.saveTokens(tokens(1));
    const other = '1d2c3b4a-5f6e-4d7c-8b9a-0f1e2d3c4b5a';
    handler = (c) => {
      if (c.path === '/designs') return { status: 200, body: { designs: [design()] } };
      if (c.method === 'PUT' && c.path === `/designs/${other}`) return { status: 200, body: design({ id: other }) };
      if (c.method === 'DELETE') return { status: 200, body: design({ version: 2, deletedAt: '2026-12-13T10:01:00.000Z' }) };
      return { status: 500 };
    };
    await designs.loadDesigns((e) => { throw e; });
    await designs.syncDesigns([project({ id: other }) as never], (e) => { throw e; });
    expect(calls.filter((c) => c.method !== 'GET').map((c) => [c.method, c.path, (c.body as { baseVersion?: number } | undefined)?.baseVersion])).toEqual([
      ['PUT', `/designs/${other}`, 0], ['DELETE', '/designs/6f1c1b1e-6a3b-4f7e-9d7e-1f2a3b4c5d6e', undefined],
    ]);
    handler = () => ({ status: 409, body: errorBody('DESIGN_CHANGED_ELSEWHERE', 'reload') });
    const errs: string[] = [];
    calls = [];
    await designs.syncDesigns([project({ id: other, name: 'Edited' }) as never], (e) => errs.push(e.code));
    expect(errs).toEqual(['DESIGN_CHANGED_ELSEWHERE']);
    expect(calls).toHaveLength(1);
  });
});

describe('AI readings, AI runs and error reports', () => {
  const photoId = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
  const photo = (over: Record<string, unknown> = {}) => ({ id: photoId, status: 'ready', contentType: 'image/jpeg', width: 400, height: 300, bytes: 10, failureCode: null, annotation: null, createdAt: '2026-12-13T10:00:00.000Z', sizes: {}, ...over });

  it('saves what the AI read with the photo, and never with the design', async () => {
    const { client, designs } = await load();
    const photos = await import('../photos');
    await client.saveTokens(tokens(1));
    const note = { description: 'Waves on a sandy beach', tags: ['beach', 'sea'], model: 'Qwen3-VL 2B Instruct (Q4_K_M)' };
    handler = (c) => (c.path === `/photos/${photoId}/annotation` ? { status: 200, body: photo({ annotation: note }) } : c.method === 'PUT' ? { status: 200, body: { id: 'd', version: 1 } } : { status: 500 });
    await photos.saveAnnotation({ id: photoId, uri: 'file:///cache/x.jpg' }, note, note.model);
    expect(calls[0]).toMatchObject({ method: 'PUT', path: `/photos/${photoId}/annotation`, body: note });
    calls = [];
    const frames = [{ id: 'f1', x: 0, y: 0, width: 100, height: 100, rotation: 0, photo: { id: photoId, uri: 'file:///cache/x.jpg', width: 400, height: 300, description: note.description, tags: note.tags } }];
    await designs.syncDesigns([{ id: '6f1c1b1e-6a3b-4f7e-9d7e-1f2a3b4c5d6e', name: 'B', width: 1080, height: 1350, background: '#fff', frames } as never], () => {});
    expect((calls[0]!.body as { design: { frames: { photo: object }[] } }).design.frames[0]!.photo).toEqual({ photoId, width: 400, height: 300 });
  });

  it("shows a design whose photo can't load with an empty spot, and passes the photo's error on", async () => {
    const { client, designs } = await load();
    await client.saveTokens(tokens(1));
    const frames = [{ id: 'f1', x: 0, y: 0, width: 100, height: 100, rotation: 0, photo: { photoId, width: 400, height: 300 } }];
    handler = (c) => (c.path === '/designs'
      ? { status: 200, body: { designs: [{ id: '6f1c1b1e-6a3b-4f7e-9d7e-1f2a3b4c5d6e', name: 'B', width: 1080, height: 1350, background: '#fff', slides: null, post: null, frames, version: 1, createdAt: '2026-12-13T10:00:00.000Z', updatedAt: '2026-12-13T10:00:00.000Z', deletedAt: null }] } }
      : { status: 200, body: photo({ status: 'failed', failureCode: 'PHOTO_TYPE_NOT_SUPPORTED' }) });
    const errs: string[] = [];
    const list = await designs.loadDesigns((e) => errs.push(e.code));
    expect(list[0]!.frames[0]!.photo).toMatchObject({ id: photoId, uri: '' });
    expect(errs).toEqual(['PHOTO_TYPE_NOT_SUPPORTED']);
  });

  it('sends AI runs in a batch with the model and content version, and keeps them when the server is out of reach', async () => {
    const { client } = await load();
    const content = await import('../content');
    const runs = await import('../aiRuns');
    await client.saveTokens(tokens(1));
    const { contentBody } = await import('../../../api/src/content/source');
    const { resolveFiles } = await import('../../../api/src/content/files');
    handler = () => ({ status: 200, body: { ...resolveFiles(contentBody()).body, version: 7, minAppVersion: '1.0.0', publishedAt: '2026-12-13T09:00:00.000Z' } });
    await content.loadContent();
    const run = { task: 'describe_photo' as const, ms: 812, promptTokens: 400, replyTokens: 30, outcome: 'ok' as const, errorCode: null, ranAt: '2026-12-13T10:00:00.000Z' };
    runs.recordAiRun('Qwen3-VL 2B Instruct (Q4_K_M)', run);
    runs.recordAiRun('Qwen3-VL 2B Instruct (Q4_K_M)', { ...run, outcome: 'error', errorCode: 'AI_TIMEOUT' });
    calls = [];
    handler = () => 'offline';
    await runs.flushAiRuns();
    handler = () => ({ status: 204 });
    calls = [];
    await runs.flushAiRuns();
    const sent = calls.find((c) => c.path === '/ai/runs')!.body as { runs: { model: string; contentVersion: number; errorCode: string | null }[] };
    expect(sent.runs.map((r) => [r.model, r.contentVersion, r.errorCode])).toEqual([['Qwen3-VL 2B Instruct (Q4_K_M)', 7, null], ['Qwen3-VL 2B Instruct (Q4_K_M)', 7, 'AI_TIMEOUT']]);
    calls = [];
    await runs.flushAiRuns();
    expect(calls.filter((c) => c.path === '/ai/runs')).toEqual([]);
  });

  it('turns an unexpected error into APP_ERROR with its reason, and reports it to the server', async () => {
    const { client, errors } = await load();
    const report = await import('../report');
    await client.saveTokens(tokens(1));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const shown = errors.asApiError(new TypeError('x is undefined'), 'editor');
    expect(shown).toMatchObject({ code: 'APP_ERROR', title: 'Something went wrong', details: { reason: 'x is undefined' } });
    handler = () => ({ status: 204 });
    await report.flushErrors();
    const body = calls.find((c) => c.path === '/client/errors')!.body as { errors: { code: string; where: string; message: string }[] };
    expect(body.errors).toEqual([expect.objectContaining({ code: 'TypeError', where: 'editor', message: 'x is undefined' })]);
    warn.mockRestore();
  });
});

describe('content release', () => {
  const release = async (version: number) => {
    const { contentBody } = await import('../../../api/src/content/source');
    const { resolveFiles } = await import('../../../api/src/content/files');
    return { ...resolveFiles(contentBody()).body, version, minAppVersion: '1.0.0', publishedAt: '2026-12-13T09:00:00.000Z' };
  };

  it('loads the release without a sign-in, sends the app version, and gives core its templates', async () => {
    await load();
    const content = await import('../content');
    const core = await import('../../core');
    const r = await release(3);
    handler = () => ({ status: 200, body: r });
    await content.loadContent();
    expect(content.getContent()).toMatchObject({ status: 'ready', release: { version: 3 } });
    expect(calls[0]).toMatchObject({ method: 'GET', path: '/content' });
    expect(calls[0]!.headers.authorization).toBeUndefined();
    expect(calls[0]!.headers['x-app-version']).toBe('1.0.0');
    expect(core.coreContent().version).toBe(3);
    expect(content.aiProfile('Qwen3-VL 2B Instruct (Q4_K_M)')?.settings.temperature).toBe(0.2);
    expect(content.aiProfile('Another model')).toBeNull();
    expect(content.flag('newHome')).toBe(false);
  });

  it('shows the error when the first load fails, keeps the release when a refresh fails, and asks to update when too old', async () => {
    await load();
    const content = await import('../content');
    handler = () => 'offline';
    await content.loadContent();
    expect(content.getContent()).toMatchObject({ status: 'error', error: { code: 'NETWORK_OFFLINE' } });
    const r = await release(4);
    handler = () => ({ status: 200, body: r });
    await content.loadContent();
    expect(content.getContent().status).toBe('ready');
    handler = () => 'offline';
    await content.loadContent();
    expect(content.getContent()).toMatchObject({ status: 'ready', release: { version: 4 } });
    handler = () => ({ status: 426, body: errorBody('CONTENT_NEEDS_UPDATE', 'update_app') });
    await content.loadContent();
    expect(content.getContent()).toMatchObject({ status: 'error', error: { code: 'CONTENT_NEEDS_UPDATE' } });
  });
});
