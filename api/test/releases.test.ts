import { afterEach, describe, expect, it } from 'vitest';
import { ApiErrorBody, ContentRelease } from '@framely/shared';
import { contentBody, MIN_APP_VERSION } from '../src/content/source';
import { accountsApp } from './db';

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
    expect(await ctx.releases.publish(contentBody(), MIN_APP_VERSION, 'first')).toEqual({ version: 1, published: true });
    expect(await ctx.releases.publish(contentBody(), MIN_APP_VERSION)).toEqual({ version: 1, published: false });
    const changed = { ...contentBody(), flags: { newHome: true } };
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
    await ctx.releases.publish(contentBody(), '1.2.0');
    expect(code(await get(ctx, '1.1.9'))).toBe('CONTENT_NEEDS_UPDATE');
    expect((await get(ctx, '1.1.9')).statusCode).toBe(426);
    expect((await get(ctx, '1.10.0')).statusCode).toBe(200);
    expect(code(await get(ctx))).toBe('VALIDATION_FAILED');
  });

  it('refuses content that does not check out, and publishes nothing', async () => {
    ctx = await accountsApp();
    const body = contentBody();
    await expect(ctx.releases.publish({ ...body, sizes: [] }, MIN_APP_VERSION)).rejects.toThrow();
    const dup = { ...body, templates: [...body.templates, body.templates[0]] };
    await expect(ctx.releases.publish(dup, MIN_APP_VERSION)).rejects.toThrow(/used twice/);
    await expect(ctx.releases.publish(body, 'latest')).rejects.toThrow(/x.y.z/);
    expect(await ctx.releases.latest()).toBeNull();
  });
});
