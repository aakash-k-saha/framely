import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { afterEach, describe, expect, it } from 'vitest';
import { ApiErrorBody, Design, DesignsResponse, Photo, PhotoUploadResponse } from '@framely/shared';
import { accountsApp } from './db';
import { asUser, scoped } from '../src/db/client';
import { aiRuns, designs as designsTable, photoAnnotations, photos as photosTable, photoVariants } from '../src/db/schema';

type Ctx = Awaited<ReturnType<typeof accountsApp>>;
let ctx: Ctx | null = null;
const open = async (o?: Parameters<typeof accountsApp>[0]) => (ctx = await accountsApp(o));
afterEach(async () => { await ctx?.close(); ctx = null; });

const code = (res: { json: () => unknown }) => ApiErrorBody.parse(res.json()).error.code;
const designInput = (over: Record<string, unknown> = {}) => ({
  name: 'Beach day', width: 1080, height: 1350, background: '#FFFFFF', slides: null, post: null,
  frames: [{ id: 'f1', x: 0, y: 0, width: 540, height: 675, rotation: 0, photo: null }], ...over,
});

async function user(c: Ctx, email = 'a@example.com', device = 'dev-a') {
  const s = await c.signIn(email);
  const h = { ...c.bearer(s.tokens.accessToken), 'x-device-id': device };
  return { ...s, h };
}

/** Uploads bytes the way the app does: start, part links, PUT each part, complete. */
async function upload(c: Ctx, h: Record<string, string>, body: Buffer, contentType = 'image/jpeg', { skipLastPart = false } = {}) {
  const start = PhotoUploadResponse.parse((await c.app.inject({ method: 'POST', url: '/photos', headers: h, payload: { contentType, bytes: body.length } })).json());
  const parts = Array.from({ length: start.partCount }, (_, i) => i + 1);
  const links = (await c.app.inject({ method: 'POST', url: `/photos/${start.photo.id}/parts`, headers: h, payload: { partNumbers: parts } })).json().links as { partNumber: number; url: string }[];
  const etags = [];
  for (const l of links) {
    if (skipLastPart && l.partNumber === start.partCount) continue;
    const chunk = body.subarray((l.partNumber - 1) * start.partBytes, l.partNumber * start.partBytes);
    const res = await fetch(l.url, { method: 'PUT', body: chunk });
    expect(res.status).toBe(200);
    etags.push({ partNumber: l.partNumber, etag: res.headers.get('etag')! });
  }
  const done = await c.app.inject({ method: 'POST', url: `/photos/${start.photo.id}/complete`, headers: h, payload: { parts: etags } });
  return { id: start.photo.id, start, done };
}

const jpeg = (w: number, h: number) => sharp({ create: { width: w, height: h, channels: 3, background: '#3a7bc0' } }).jpeg({ quality: 95 }).toBuffer();

describe('designs', () => {
  it('creates, lists, opens and saves a design, counting versions', async () => {
    const c = await open();
    const a = await user(c);
    const created = await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput() });
    expect(created.statusCode).toBe(201);
    const d = Design.parse(created.json());
    expect(d).toMatchObject({ name: 'Beach day', version: 1, deletedAt: null });
    const saved = await c.app.inject({ method: 'PUT', url: `/designs/${d.id}`, headers: a.h, payload: { baseVersion: 1, design: designInput({ name: 'Beach evening' }) } });
    expect(Design.parse(saved.json())).toMatchObject({ name: 'Beach evening', version: 2 });
    const list = DesignsResponse.parse((await c.app.inject({ method: 'GET', url: '/designs', headers: a.h })).json());
    expect(list.designs.map((x) => [x.id, x.version])).toEqual([[d.id, 2]]);
  });

  it('never overwrites a save made on another device', async () => {
    const c = await open();
    const a = await user(c);
    const d = Design.parse((await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput() })).json());
    await c.app.inject({ method: 'PUT', url: `/designs/${d.id}`, headers: a.h, payload: { baseVersion: 1, design: designInput({ name: 'From phone' }) } });
    const stale = await c.app.inject({ method: 'PUT', url: `/designs/${d.id}`, headers: a.h, payload: { baseVersion: 1, design: designInput({ name: 'From iPad' }) } });
    expect(stale.statusCode).toBe(409);
    expect(ApiErrorBody.parse(stale.json()).error).toMatchObject({ code: 'DESIGN_CHANGED_ELSEWHERE', details: { currentVersion: 2 } });
    expect(Design.parse((await c.app.inject({ method: 'GET', url: `/designs/${d.id}`, headers: a.h })).json()).name).toBe('From phone');
  });

  it('creates a design under the id the app made, once', async () => {
    const c = await open();
    const a = await user(c, 'a@example.com');
    const b = await user(c, 'b@example.com');
    const id = '0b7e4c1a-8f2d-4c3e-9a1b-2c3d4e5f6a7b';
    const first = await c.app.inject({ method: 'PUT', url: `/designs/${id}`, headers: a.h, payload: { baseVersion: 0, design: designInput() } });
    expect(Design.parse(first.json())).toMatchObject({ id, version: 1 });
    expect(code(await c.app.inject({ method: 'PUT', url: `/designs/${id}`, headers: a.h, payload: { baseVersion: 0, design: designInput() } }))).toBe('DESIGN_CHANGED_ELSEWHERE');
    expect(code(await c.app.inject({ method: 'PUT', url: `/designs/${id}`, headers: b.h, payload: { baseVersion: 0, design: designInput() } }))).toBe('DESIGN_NOT_FOUND');
  });

  it("keeps each account's designs to itself", async () => {
    const c = await open();
    const a = await user(c, 'a@example.com');
    const b = await user(c, 'b@example.com');
    const d = Design.parse((await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput() })).json());
    expect(code(await c.app.inject({ method: 'GET', url: `/designs/${d.id}`, headers: b.h }))).toBe('DESIGN_NOT_FOUND');
    expect(code(await c.app.inject({ method: 'PUT', url: `/designs/${d.id}`, headers: b.h, payload: { baseVersion: 1, design: designInput() } }))).toBe('DESIGN_NOT_FOUND');
    expect(code(await c.app.inject({ method: 'DELETE', url: `/designs/${d.id}`, headers: b.h }))).toBe('DESIGN_NOT_FOUND');
    expect(DesignsResponse.parse((await c.app.inject({ method: 'GET', url: '/designs', headers: b.h })).json()).designs).toEqual([]);
  });

  it("refuses a frame that points at someone else's photo, or one that doesn't exist", async () => {
    const c = await open();
    const a = await user(c, 'a@example.com');
    const b = await user(c, 'b@example.com');
    const theirs = await upload(c, b.h, await jpeg(800, 600));
    const frames = [{ id: 'f1', x: 0, y: 0, width: 500, height: 400, rotation: 0, photo: { photoId: theirs.id, width: 800, height: 600 } }];
    const res = await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput({ frames }) });
    expect(res.statusCode).toBe(400);
    expect(ApiErrorBody.parse(res.json()).error.details).toMatchObject({ photoIds: [theirs.id] });
  });

  it('checks the canvas limits, carousels included', async () => {
    const c = await open();
    const a = await user(c);
    expect(code(await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput({ width: 5000 }) }))).toBe('VALIDATION_FAILED');
    expect((await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput({ width: 10800, slides: 10 }) })).statusCode).toBe(201);
  });

  it('deletes into Recently deleted, restores, and removes for good after 30 days', async () => {
    let t = new Date('2026-12-13T10:00:00Z');
    const c = await open({ now: () => t });
    const a = await user(c);
    const d = Design.parse((await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput() })).json());
    const del = Design.parse((await c.app.inject({ method: 'DELETE', url: `/designs/${d.id}`, headers: a.h })).json());
    expect(del.deletedAt).toBe('2026-12-13T10:00:00.000Z');
    expect(DesignsResponse.parse((await c.app.inject({ method: 'GET', url: '/designs', headers: a.h })).json()).designs).toEqual([]);
    expect(DesignsResponse.parse((await c.app.inject({ method: 'GET', url: '/designs?deleted=true', headers: a.h })).json()).designs).toHaveLength(1);
    const back = Design.parse((await c.app.inject({ method: 'POST', url: `/designs/${d.id}/restore`, headers: a.h })).json());
    expect(back).toMatchObject({ deletedAt: null, version: 3 });
    await c.app.inject({ method: 'DELETE', url: `/designs/${d.id}`, headers: a.h });
    t = new Date('2027-01-13T10:01:00Z');
    expect(await c.designs.purgeDeleted()).toBe(1);
    const later = await user(c); // the first sign-in's access token has expired by now
    expect(code(await c.app.inject({ method: 'POST', url: `/designs/${d.id}/restore`, headers: later.h }))).toBe('DESIGN_NOT_FOUND');
  });
});

describe('photos', () => {
  it('uploads in parts straight to storage and makes the sizes', async () => {
    const c = await open();
    const a = await user(c);
    const original = Buffer.concat([await jpeg(4032, 3024), Buffer.alloc(9 * 1024 * 1024)]); // two parts: JPEG data, then padding
    const { id, start, done } = await upload(c, a.h, original);
    expect(start.partCount).toBe(2);
    expect(Photo.parse(done.json())).toMatchObject({ status: 'processing' });
    expect(c.queued).toEqual([id]);
    await c.photos.process(id);
    const p = Photo.parse((await c.app.inject({ method: 'GET', url: `/photos/${id}`, headers: a.h })).json());
    expect(p).toMatchObject({ status: 'ready', contentType: 'image/jpeg', width: 4032, height: 3024, bytes: original.length });
    expect(Object.fromEntries(Object.entries(p.sizes).map(([k, v]) => [k, [v.width, v.height]]))).toEqual({ thumb: [384, 288], preview: [1440, 1080], large: [4032, 3024], original: [4032, 3024] });
    const thumb = await fetch(p.sizes.thumb!.url);
    expect(thumb.status).toBe(200);
    expect((await sharp(Buffer.from(await thumb.arrayBuffer())).metadata()).width).toBe(384);
  });

  it('reads iPhone HEIC', async () => {
    const c = await open();
    const a = await user(c);
    const { id } = await upload(c, a.h, readFileSync(new URL('./fixtures/sample.heic', import.meta.url)), 'image/heic');
    await c.photos.process(id);
    expect(Photo.parse((await c.app.inject({ method: 'GET', url: `/photos/${id}`, headers: a.h })).json())).toMatchObject({ status: 'ready', contentType: 'image/heic', width: 1200, height: 900 });
  });

  it('continues an interrupted upload from the parts storage already has', async () => {
    const c = await open();
    const a = await user(c);
    const body = Buffer.concat([await jpeg(1000, 800), Buffer.alloc(10 * 1024 * 1024)]);
    const { id, done } = await upload(c, a.h, body, 'image/jpeg', { skipLastPart: true });
    expect(done.statusCode).toBe(502);
    expect(ApiErrorBody.parse(done.json()).error).toMatchObject({ code: 'UPLOAD_FAILED', details: { partsReceived: 1 } });
    const have = (await c.app.inject({ method: 'GET', url: `/photos/${id}/parts`, headers: a.h })).json().parts as { partNumber: number; etag: string }[];
    expect(have.map((p) => p.partNumber)).toEqual([1]);
    const [link] = (await c.app.inject({ method: 'POST', url: `/photos/${id}/parts`, headers: a.h, payload: { partNumbers: [2] } })).json().links;
    const put = await fetch(link.url, { method: 'PUT', body: body.subarray(8 * 1024 * 1024) });
    const parts = [...have.map(({ partNumber, etag }) => ({ partNumber, etag })), { partNumber: 2, etag: put.headers.get('etag')! }];
    expect((await c.app.inject({ method: 'POST', url: `/photos/${id}/complete`, headers: a.h, payload: { parts } })).statusCode).toBe(200);
  });

  it('marks a file that is not a photo as failed, with its error code', async () => {
    const c = await open();
    const a = await user(c);
    const { id } = await upload(c, a.h, Buffer.from('<html>this is not a photo</html>'));
    await c.photos.process(id);
    expect(Photo.parse((await c.app.inject({ method: 'GET', url: `/photos/${id}`, headers: a.h })).json())).toMatchObject({ status: 'failed', failureCode: 'PHOTO_TYPE_NOT_SUPPORTED', sizes: {} });
  });

  it("doesn't show one account's photo to another", async () => {
    const c = await open();
    const a = await user(c, 'a@example.com');
    const b = await user(c, 'b@example.com');
    const { id } = await upload(c, a.h, await jpeg(500, 500));
    expect(code(await c.app.inject({ method: 'GET', url: `/photos/${id}`, headers: b.h }))).toBe('NOT_FOUND');
    expect(code(await c.app.inject({ method: 'POST', url: `/photos/${id}/parts`, headers: b.h, payload: { partNumbers: [1] } }))).toBe('NOT_FOUND');
  });
});

describe('row-level security', () => {
  it("lets the API's database role see only the signed-in account's rows, whatever the query asks for", async () => {
    const c = await open();
    const a = await user(c, 'a@example.com', 'dev-a');
    const b = await user(c, 'b@example.com', 'dev-b');
    const { id } = await upload(c, a.h, await jpeg(300, 200));
    await c.photos.process(id);
    await c.app.inject({ method: 'PUT', url: `/photos/${id}/annotation`, headers: a.h, payload: { description: 'A beach', tags: [], model: 'm' } });
    await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput({ frames: [{ id: 'f1', x: 0, y: 0, width: 500, height: 400, rotation: 0, photo: { photoId: id, width: 300, height: 200 } }] }) });
    await c.app.inject({ method: 'POST', url: '/ai/runs', headers: a.h, payload: { runs: [{ task: 'describe_photo', model: 'm', contentVersion: 1, ms: 5, promptTokens: null, replyTokens: null, outcome: 'ok', errorCode: null, ranAt: new Date().toISOString() }] } });
    const db = scoped(c.appDb);
    // No owner filter in these queries: the database alone decides.
    const everything = async () => [
      (await db.select().from(designsTable)).length, (await db.select().from(photosTable)).length,
      (await db.select().from(photoVariants)).length > 0 ? 1 : 0, (await db.select().from(photoAnnotations)).length, (await db.select().from(aiRuns)).length,
    ];
    expect(await asUser(c.appDb, a.user.id, everything)).toEqual([1, 1, 1, 1, 1]);
    expect(await asUser(c.appDb, b.user.id, everything)).toEqual([0, 0, 0, 0, 0]);
    expect(await everything()).toEqual([0, 0, 0, 0, 0]); // outside an account's transaction: nothing
    // Nor can it write a row for another account.
    await expect(asUser(c.appDb, b.user.id, () => db.insert(designsTable).values({ ownerId: a.user.id, name: 'x', width: 1, height: 1, background: '#fff', frames: [] }))).rejects.toMatchObject({ cause: expect.objectContaining({ message: expect.stringMatching(/row-level security/) }) });
  });
});

describe('photo cleanup', () => {
  it('removes photos no design uses after a day, those of designs removed for good, and every file of a deleted account', async () => {
    let t = new Date();
    const c = await open({ now: () => t });
    const a = await user(c);
    const ids: string[] = [];
    for (const n of [1, 2, 3]) {
      const { id } = await upload(c, a.h, await jpeg(300 + n, 200));
      await c.photos.process(id);
      ids.push(id);
    }
    const [used, inDeleted, unused] = ids as [string, string, string];
    const started = PhotoUploadResponse.parse((await c.app.inject({ method: 'POST', url: '/photos', headers: a.h, payload: { contentType: 'image/jpeg', bytes: 1000 } })).json()).photo.id;
    const frame = (photoId: string) => ({ id: 'f1', x: 0, y: 0, width: 500, height: 400, rotation: 0, photo: { photoId, width: 300, height: 200 } });
    await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput({ frames: [frame(used)] }) });
    const gone = Design.parse((await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput({ frames: [frame(inDeleted)] }) })).json());
    await c.app.inject({ method: 'DELETE', url: `/designs/${gone.id}`, headers: a.h });
    const keysOf = async (id: string) => (await c.sql`select storage_key from photo_variants where photo_id = ${id}`).map((r) => r.storage_key as string);
    const unusedKeys = await keysOf(unused);
    expect(unusedKeys.length).toBeGreaterThan(1);

    expect(await c.photos.purgeUnused()).toBe(0); // under a day old: the design may not be saved yet
    t = new Date(Date.now() + 2 * 86_400_000);
    expect(await c.photos.purgeUnused()).toBe(2); // the unused one and the upload never finished
    expect((await c.sql`select id from photos order by id`).map((r) => r.id).sort()).toEqual([used, inDeleted].sort());
    for (const k of unusedKeys) await expect(c.storage.get(k)).rejects.toThrow();
    expect(started).toBeTruthy();

    t = new Date(Date.now() + 40 * 86_400_000);
    await c.designs.purgeDeleted();
    expect(await c.photos.purgeUnused()).toBe(1);

    const usedKeys = await keysOf(used);
    await c.sql`update users set status = 'deletion_scheduled', delete_after = ${new Date(t.getTime() - 1000).toISOString()} where id = ${a.user.id}`;
    expect(await c.auth.purgeDeletedAccounts((u) => c.photos.removeAllOf(u))).toEqual([a.user.id]);
    for (const k of usedKeys) await expect(c.storage.get(k)).rejects.toThrow();
    expect((await c.sql`select count(*)::int as n from photos`)[0]!.n).toBe(0);
  });
});

describe('AI results and runs', () => {
  it('saves what the AI read in a photo once, and every design that shows the photo carries it', async () => {
    const c = await open();
    const a = await user(c);
    const { id } = await upload(c, a.h, await jpeg(800, 600));
    const note = { description: 'Waves on a sandy beach', tags: ['beach', 'sea'], model: 'Qwen3-VL 2B Instruct (Q4_K_M)' };
    const started = PhotoUploadResponse.parse((await c.app.inject({ method: 'POST', url: '/photos', headers: a.h, payload: { contentType: 'image/jpeg', bytes: 1000 } })).json());
    expect(code(await c.app.inject({ method: 'PUT', url: `/photos/${started.photo.id}/annotation`, headers: a.h, payload: note }))).toBe('VALIDATION_FAILED');
    // Read while the server is still making its sizes: saved, and still there once it is ready.
    expect((await c.app.inject({ method: 'PUT', url: `/photos/${id}/annotation`, headers: a.h, payload: note })).statusCode).toBe(200);
    await c.photos.process(id);
    const put = await c.app.inject({ method: 'PUT', url: `/photos/${id}/annotation`, headers: a.h, payload: note });
    expect(Photo.parse(put.json()).annotation).toEqual(note);
    // The design keeps only the photo id and size; reading it back adds what the AI saved.
    const frame = { id: 'f1', x: 0, y: 0, width: 540, height: 675, rotation: 0, photo: { photoId: id, width: 800, height: 600, description: 'stale copy', tags: ['old'] } };
    const d = Design.parse((await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput({ frames: [frame] }) })).json());
    expect(d.frames[0]!.photo).toEqual({ photoId: id, width: 800, height: 600, description: note.description, tags: note.tags });
    const [row] = await c.sql`select frames from designs where id = ${d.id}`;
    expect((row!.frames as { photo: Record<string, unknown> }[])[0]!.photo).toEqual({ photoId: id, width: 800, height: 600 });
    const b = await user(c, 'b@example.com', 'dev-b');
    expect((await c.app.inject({ method: 'PUT', url: `/photos/${id}/annotation`, headers: b.h, payload: note })).statusCode).toBe(404);
  });

  it('records AI runs without prompts or replies, and removes them after 90 days', async () => {
    let t = new Date('2026-12-13T09:00:00Z');
    const c = await open({ now: () => t });
    const a = await user(c);
    const run = { task: 'describe_photo', model: 'Qwen3-VL 2B Instruct (Q4_K_M)', contentVersion: 2, ms: 840, promptTokens: 410, replyTokens: 32, outcome: 'ok', errorCode: null, ranAt: t.toISOString() };
    const res = await c.app.inject({ method: 'POST', url: '/ai/runs', headers: a.h, payload: { runs: [run, { ...run, outcome: 'error', errorCode: 'AI_TIMEOUT' }] } });
    expect(res.statusCode).toBe(204);
    const rows = await c.sql`select task, outcome, error_code, device_id, prompt_tokens from ai_runs order by outcome desc`;
    expect(rows.map((r) => [r.task, r.outcome, r.error_code, r.device_id, r.prompt_tokens])).toEqual([['describe_photo', 'ok', null, 'dev-a', 410], ['describe_photo', 'error', 'AI_TIMEOUT', 'dev-a', 410]]);
    expect(code(await c.app.inject({ method: 'POST', url: '/ai/runs', headers: a.h, payload: { runs: [{ ...run, prompt: 'secret' , task: 'nope' }] } }))).toBe('VALIDATION_FAILED');
    expect((await c.app.inject({ method: 'POST', url: '/ai/runs', payload: { runs: [run] } })).statusCode).toBe(401);
    t = new Date('2027-03-14T09:00:00Z');
    expect(await c.aiRuns.purgeOld()).toBe(2);
  });

  it('takes error reports from the app only when signed in, and only in the report shape', async () => {
    const c = await open();
    const a = await user(c);
    const report = { code: 'TypeError', requestId: null, where: 'photo-reading', message: 'x is undefined', stack: null, at: '2026-12-13T09:00:00.000Z' };
    expect((await c.app.inject({ method: 'POST', url: '/client/errors', headers: a.h, payload: { errors: [report] } })).statusCode).toBe(204);
    expect((await c.app.inject({ method: 'POST', url: '/client/errors', payload: { errors: [report] } })).statusCode).toBe(401);
    expect(code(await c.app.inject({ method: 'POST', url: '/client/errors', headers: a.h, payload: { errors: [{ ...report, where: '' }] } }))).toBe('VALIDATION_FAILED');
  });
});

describe('download my data', () => {
  it('zips the account, every design and each original exactly as uploaded', async () => {
    const c = await open();
    const a = await user(c);
    const heic = readFileSync(new URL('./fixtures/sample.heic', import.meta.url));
    const { id } = await upload(c, a.h, heic, 'image/heic');
    await c.photos.process(id);
    const frames = [{ id: 'f1', x: 0, y: 0, width: 500, height: 400, rotation: 0, photo: { photoId: id, width: 1200, height: 900 } }];
    await c.app.inject({ method: 'POST', url: '/designs', headers: a.h, payload: designInput({ frames }) });
    const url = await c.app.listen({ port: 0, host: '127.0.0.1' });
    const res = await fetch(`${url}/me/export`, { headers: a.h });
    expect(res.headers.get('content-type')).toBe('application/zip');
    const dir = mkdtempSync(join(tmpdir(), 'export-'));
    writeFileSync(join(dir, 'x.zip'), Buffer.from(await res.arrayBuffer()));
    execFileSync('unzip', ['-q', join(dir, 'x.zip'), '-d', join(dir, 'out')]);
    expect(readdirSync(join(dir, 'out')).sort()).toEqual(['README.txt', 'account.json', 'designs.json', 'photos', 'photos.json']);
    expect(readFileSync(join(dir, 'out', 'photos', `${id}.heic`)).equals(heic)).toBe(true);
    const photosJson = JSON.parse(readFileSync(join(dir, 'out', 'photos.json'), 'utf8'));
    expect(JSON.stringify(photosJson)).toContain(id);
    const exported = JSON.parse(readFileSync(join(dir, 'out', 'designs.json'), 'utf8'));
    expect(exported.designs[0].frames[0].photo.photoId).toBe(id);
    expect(JSON.parse(readFileSync(join(dir, 'out', 'account.json'), 'utf8')).user.email).toBe('a@example.com');
    expect((await c.sql`select type from audit_events where type = 'data_exported'`).length).toBe(1);
  });
});

describe('sync events', () => {
  it("streams the account's changes to its other devices", async () => {
    const c = await open();
    const a = await user(c, 'a@example.com', 'phone');
    const b = await user(c, 'b@example.com', 'other');
    const url = await c.app.listen({ port: 0, host: '127.0.0.1' });
    const stream = await fetch(`${url}/events`, { headers: c.bearer(a.tokens.accessToken) });
    expect(stream.headers.get('content-type')).toBe('text/event-stream');
    const reader = stream.body!.getReader();
    const d = Design.parse((await c.app.inject({ method: 'POST', url: '/designs', headers: { ...a.h, 'x-device-id': 'ipad' }, payload: designInput() })).json());
    await c.app.inject({ method: 'POST', url: '/designs', headers: b.h, payload: designInput() }); // another account: not streamed
    let text = '';
    while (!text.includes('event: change')) text += new TextDecoder().decode((await reader.read()).value);
    const data = JSON.parse(text.split('data: ')[1]!.split('\n')[0]!);
    expect(data).toEqual({ type: 'design.saved', id: d.id, version: 1, deviceId: 'ipad' });
    await reader.cancel();
  });

  it('refuses the stream without a sign-in', async () => {
    const c = await open();
    expect(code(await c.app.inject({ method: 'GET', url: '/events' }))).toBe('AUTH_REQUIRED');
  });
});
