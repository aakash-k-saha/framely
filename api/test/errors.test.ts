import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ApiErrorBody, ERRORS } from '@framely/shared';
import { AppError } from '../src/errors';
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
});
