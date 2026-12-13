import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiErrorBody, ERRORS } from '@framely/shared';
import { AppError } from '../src/errors';
import { scrubEvent, startCrashReporting } from '../src/crash';
import { testApp } from './helpers';

let close: (() => Promise<unknown>) | null = null;
afterEach(async () => { await close?.(); close = null; });

describe('error responses', () => {
  it('answers an unknown route with NOT_FOUND in the shared shape, with the request id', async () => {
    const { app } = await testApp();
    close = () => app.close();
    const res = await app.inject({ method: 'GET', url: '/nope?x=1' });
    expect(res.statusCode).toBe(404);
    const body = ApiErrorBody.parse(res.json());
    expect(body.error).toMatchObject({ code: 'NOT_FOUND', title: ERRORS.NOT_FOUND.title, details: { method: 'GET', path: '/nope' } });
    expect(body.error.requestId).toBe(res.headers['x-request-id']);
  });

  it('lists each invalid field for VALIDATION_FAILED', async () => {
    const { app } = await testApp();
    close = () => app.close();
    app.post('/echo', { config: { logGroup: 'write' }, schema: { body: z.object({ name: z.string().min(1), width: z.number().int() }) } }, async (req) => req.body);
    const res = await app.inject({ method: 'POST', url: '/echo', payload: { name: '', width: 'wide' } });
    expect(res.statusCode).toBe(400);
    const body = ApiErrorBody.parse(res.json());
    expect(body.error.code).toBe('VALIDATION_FAILED');
    const fields = (body.error.details?.fields as { field: string }[]).map((f) => f.field).sort();
    expect(fields).toEqual(['name', 'width']);
  });

  it('sends the AppError code a route throws', async () => {
    const { app } = await testApp();
    close = () => app.close();
    app.get('/gone', { config: { logGroup: 'read' } }, async () => { throw new AppError('DESIGN_NOT_FOUND', { designId: 'd1' }); });
    const res = await app.inject({ method: 'GET', url: '/gone' });
    expect(res.statusCode).toBe(404);
    expect(ApiErrorBody.parse(res.json()).error).toMatchObject({ code: 'DESIGN_NOT_FOUND', action: 'reload', details: { designId: 'd1' } });
  });

  it('hides unexpected errors behind SERVER_ERROR and logs the stack', async () => {
    const { app, lines } = await testApp();
    close = () => app.close();
    app.get('/boom', { config: { logGroup: 'read' } }, async () => { throw new Error('secret internal detail'); });
    const res = await app.inject({ method: 'GET', url: '/boom' });
    expect(res.statusCode).toBe(500);
    const body = ApiErrorBody.parse(res.json());
    expect(body.error.code).toBe('SERVER_ERROR');
    expect(res.body).not.toContain('secret internal detail');
    const logged = lines.find((l) => l.kind === 'error') as { err: { message: string; stack: string } };
    expect(logged.err.message).toBe('secret internal detail');
    expect(logged.err.stack).toContain('Error');
  });

  it('tells crash reporting about unexpected errors, with the request id, and not about our own errors', async () => {
    const seen: { message: string; requestId: string }[] = [];
    const { app } = await testApp([], { onUnexpectedError: (err, requestId) => seen.push({ message: (err as Error).message, requestId }) });
    close = () => app.close();
    app.get('/boom', { config: { logGroup: 'read' } }, async () => { throw new Error('kaput'); });
    app.get('/gone', { config: { logGroup: 'read' } }, async () => { throw new AppError('DESIGN_NOT_FOUND', { designId: 'd1' }); });
    const res = await app.inject({ method: 'GET', url: '/boom' });
    await app.inject({ method: 'GET', url: '/gone' });
    expect(seen).toEqual([{ message: 'kaput', requestId: res.headers['x-request-id'] }]);
  });
});

describe('crash reporting', () => {
  it('is off when SENTRY_DSN is none', () => {
    expect(startCrashReporting(null, '1', 'test')).toBeNull();
  });

  it('sends only the account id: no email, IP, request or server name', () => {
    const event = scrubEvent({ user: { id: 'u1', email: 'a@b.c', ip_address: '1.2.3.4' } as { id: string }, request: { url: 'https://x/?token=1', headers: { authorization: 'Bearer t' } }, server_name: 'ip-10-0-0-1' });
    expect(event).toEqual({ user: { id: 'u1' } });
  });
});
