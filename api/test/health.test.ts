import { afterEach, describe, expect, it } from 'vitest';
import { ApiErrorBody, HealthResponse, ReadyResponse } from '@framely/shared';
import { failingCheck, okCheck, testApp } from './helpers';

let close: (() => Promise<unknown>) | null = null;
afterEach(async () => { await close?.(); close = null; });

describe('health and readiness', () => {
  it('reports the API is up without touching dependencies', async () => {
    const { app } = await testApp([failingCheck('database', 'down')]);
    close = () => app.close();
    const res = await app.inject({ method: 'GET', url: '/health' });
    expect(res.statusCode).toBe(200);
    const body = HealthResponse.parse(res.json());
    expect(body.version).toBe('1.2.3');
    expect(res.headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' });
    expect(res.headers['strict-transport-security']).toBeUndefined(); // only when hosted (production)
  });

  it('is ready when every dependency answers', async () => {
    const { app } = await testApp([okCheck('database'), okCheck('storage')]);
    close = () => app.close();
    const res = await app.inject({ method: 'GET', url: '/ready' });
    expect(res.statusCode).toBe(200);
    expect(ReadyResponse.parse(res.json()).checks.map((c) => c.name)).toEqual(['database', 'storage']);
  });

  it('answers 503 SERVICE_UNAVAILABLE naming the failed dependency and why', async () => {
    const { app } = await testApp([okCheck('database'), failingCheck('storage', 'bucket "framely-local" does not exist')]);
    close = () => app.close();
    const res = await app.inject({ method: 'GET', url: '/ready' });
    expect(res.statusCode).toBe(503);
    const body = ApiErrorBody.parse(res.json());
    expect(body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(body.error.retryable).toBe(true);
    const checks = body.error.details?.checks as { name: string; ok: boolean; error?: string }[];
    expect(checks.find((c) => c.name === 'storage')).toMatchObject({ ok: false, error: 'bucket "framely-local" does not exist' });
  });

  it('stops a check that hangs', async () => {
    const { runChecks } = await import('../src/checks');
    const [result] = await runChecks([{ name: 'slow', run: () => new Promise(() => {}) }], 50);
    expect(result).toMatchObject({ name: 'slow', ok: false, error: 'no answer within 50 ms' });
  });
});

describe('web preview origins', () => {
  it('answers the browser preflight for an allowed origin only', async () => {
    const { buildApp } = await import('../src/app');
    const app = await buildApp({ version: '1', env: 'development', logLevel: 'silent', checks: [], webPreviewOrigins: ['http://localhost:8081'] });
    const ask = (origin: string) => app.inject({ method: 'OPTIONS', url: '/health', headers: { origin, 'access-control-request-method': 'GET', 'access-control-request-headers': 'x-device-id' } });
    const ok = await ask('http://localhost:8081');
    expect(ok.headers['access-control-allow-origin']).toBe('http://localhost:8081');
    expect(String(ok.headers['access-control-allow-headers'])).toContain('x-device-id');
    expect((await ask('https://evil.example')).headers['access-control-allow-origin']).toBeUndefined();
    await app.close();
  });
});

describe('privacy policy', () => {
  it('serves the policy at /privacy with the operator and contact, escaped, and a strict content policy', async () => {
    const { app } = await testApp([], { operator: { name: 'Framely <Labs>', contactEmail: 'privacy@framely.app' } });
    close = () => app.close();
    const res = await app.inject({ method: 'GET', url: '/privacy' });
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.body).toContain('Framely &#60;Labs&#62;');
    expect(res.body).toContain('mailto:privacy@framely.app');
    expect(res.body).toContain('Mumbai');
  });
});

describe('behind the load balancer', () => {
  it('reads the client address from X-Forwarded-For only when told to trust one proxy', async () => {
    for (const [hops, want] of [[0, '127.0.0.1'], [1, '203.0.113.9']] as const) {
      const { app } = await testApp([], { trustProxyHops: hops });
      app.get('/ip', { config: { logGroup: 'system' } }, async (req) => ({ ip: req.ip }));
      const res = await app.inject({ method: 'GET', url: '/ip', headers: { 'x-forwarded-for': '203.0.113.9' } });
      await app.close();
      expect(res.json().ip).toBe(want);
    }
  });
});
