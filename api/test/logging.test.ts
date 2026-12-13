import { afterEach, describe, expect, it } from 'vitest';
import { okCheck, testApp } from './helpers';
import { timed } from '../src/timing';

let close: (() => Promise<unknown>) | null = null;
afterEach(async () => { await close?.(); close = null; });

describe('request logging', () => {
  it('writes one line per call with every traceable field', async () => {
    const { app, requestLines } = await testApp([okCheck('database')]);
    close = () => app.close();
    const res = await app.inject({ method: 'GET', url: '/ready', headers: { 'x-device-id': 'dev-1', 'x-app-version': '1.0.0', authorization: 'Bearer secret' } });
    const [line] = requestLines();
    expect(requestLines()).toHaveLength(1);
    expect(line).toMatchObject({
      kind: 'request',
      requestId: res.headers['x-request-id'],
      logGroup: 'system',
      method: 'GET',
      route: '/ready',
      path: '/ready',
      status: 200,
      userId: null,
      deviceId: 'dev-1',
      appVersion: '1.0.0',
      errorCode: null,
      service: 'api',
      version: '1.2.3',
    });
    for (const k of ['durationMs', 'dbMs', 'storageMs']) expect(typeof line?.[k]).toBe('number');
    expect(JSON.stringify(line)).not.toContain('secret');
  });

  it('keeps a valid incoming request id and replaces an unsafe one', async () => {
    const { app } = await testApp();
    close = () => app.close();
    const kept = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'req_from-app-123' } });
    expect(kept.headers['x-request-id']).toBe('req_from-app-123');
    const replaced = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'bad id\nwith newline' } });
    expect(replaced.headers['x-request-id']).toMatch(/^req_[0-9a-f-]{36}$/);
  });

  it('records the error code and the time spent in the database', async () => {
    const { app, requestLines } = await testApp([{ name: 'database', run: () => timed('db', () => new Promise((r) => setTimeout(r, 20))) }, { name: 'storage', run: async () => { throw new Error('down'); } }]);
    close = () => app.close();
    await app.inject({ method: 'GET', url: '/ready' });
    const [line] = requestLines();
    expect(line).toMatchObject({ status: 503, errorCode: 'SERVICE_UNAVAILABLE', level: 50 });
    expect(line?.dbMs as number).toBeGreaterThanOrEqual(15);
  });
});
