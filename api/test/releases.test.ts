import { afterEach, describe, expect, it } from 'vitest';
import { ApiErrorBody, ContentRelease } from '@framely/shared';
import { resolveFiles } from '../src/content/files';
import { publishSource } from '../src/content/service';
import { contentBody, MIN_APP_VERSION } from '../src/content/source';
import { accountsApp } from './db';

/** The source with files named by hash, as publishing names them (files not uploaded). */
const resolved = () => resolveFiles(contentBody()).body;

type Ctx = Awaited<ReturnType<typeof accountsApp>>;
let ctx: Ctx | null = null;
afterEach(async () => { await ctx?.close(); ctx = null; });

const get = (c: Ctx, appVersion?: string) => c.app.inject({ method: 'GET', url: '/content', headers: appVersion ? { 'x-app-version': appVersion } : {} });
const code = (res: { json: () => unknown }) => ApiErrorBody.parse(res.json()).error.code;

describe('content releases', () => {
  it('says templates are not ready until a release is published', async () => {
    ctx = await accountsApp();
    const res = await get(ctx, '1.0.0');
    expect(res.statusCode).toBe(503);
    expect(code(res)).toBe('CONTENT_UNAVAILABLE');
  });

  it('publishes the source as version 1, skips an unchanged publish, and serves the newest', async () => {
    ctx = await accountsApp();
    expect(await ctx.releases.publish(resolved(), MIN_APP_VERSION, 'first')).toEqual({ version: 1, published: true });
    expect(await ctx.releases.publish(resolved(), MIN_APP_VERSION)).toEqual({ version: 1, published: false });
    const changed = { ...resolved(), flags: { newHome: true } };
    expect(await ctx.releases.publish(changed, MIN_APP_VERSION)).toEqual({ version: 2, published: true });
    const res = await get(ctx, '1.0.0');
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('no-cache');
    const r = ContentRelease.parse(res.json());
    expect(r).toMatchObject({ version: 2, minAppVersion: '1.0.0', flags: { newHome: true } });
    expect(r.templates.length).toBeGreaterThan(30);
    expect(r.ai[0]?.model).toBe('Qwen3-VL 2B Instruct (Q4_K_M)');
  });

  it('asks an older app to update, and needs the app version', async () => {
    ctx = await accountsApp();
    await ctx.releases.publish(resolved(), '1.2.0');
    expect(code(await get(ctx, '1.1.9'))).toBe('CONTENT_NEEDS_UPDATE');
    expect((await get(ctx, '1.1.9')).statusCode).toBe(426);
    expect((await get(ctx, '1.10.0')).statusCode).toBe(200);
    expect(code(await get(ctx))).toBe('VALIDATION_FAILED');
  });

  it('uploads the pictures and fonts under the hash of their bytes and serves them, cacheable forever', async () => {
    ctx = await accountsApp();
    expect((await publishSource({ releases: ctx.releases, storage: ctx.storage }, contentBody(), MIN_APP_VERSION)).published).toBe(true);
    const r = ContentRelease.parse((await get(ctx, '1.0.0')).json());
    const font = r.fonts.find((f) => f.id === 'hand')!;
    expect(font.file).toMatch(/^[0-9a-f]{64}\.ttf$/);
    const res = await ctx.app.inject({ method: 'GET', url: `/content/files/${font.file}` });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('font/ttf');
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.rawPayload.length).toBeGreaterThan(100_000);
    const pic = await ctx.app.inject({ method: 'GET', url: `/content/files/${r.artwork.greenhouse!.file}` });
    expect(pic.headers['content-type']).toBe('image/jpeg');
    expect((await ctx.app.inject({ method: 'GET', url: `/content/files/${'0'.repeat(64)}.jpg` })).statusCode).toBe(404);
    expect((await ctx.app.inject({ method: 'GET', url: '/content/files/..%2Fsecret.jpg' })).statusCode).toBe(400);
  });

  it('treats a release from before a schema change as not ready, until the content is published again', async () => {
    ctx = await accountsApp();
    await ctx.sql`insert into content_releases (min_app_version, digest, body) values ('1.0.0', 'old', '{"sizes":[]}')`;
    const res = await get(ctx, '1.0.0');
    expect(res.statusCode).toBe(503);
    expect(code(res)).toBe('CONTENT_UNAVAILABLE');
    expect((await ctx.releases.publish(resolved(), MIN_APP_VERSION)).version).toBe(2);
    expect((await get(ctx, '1.0.0')).statusCode).toBe(200);
  });

  it('refuses content that does not check out, and publishes nothing', async () => {
    ctx = await accountsApp();
    const body = resolved();
    await expect(ctx.releases.publish({ ...body, sizes: [] }, MIN_APP_VERSION)).rejects.toThrow();
    const dup = { ...body, templates: [...body.templates, body.templates[0]] };
    await expect(ctx.releases.publish(dup, MIN_APP_VERSION)).rejects.toThrow(/used twice/);
    await expect(ctx.releases.publish(body, 'latest')).rejects.toThrow(/x.y.z/);
    expect(await ctx.releases.latest()).toBeNull();
  });
});
