import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { ApiErrorBody, HealthResponse, ReadyResponse } from '@framely/shared';
import { AppError } from '../errors';
import { runChecks, type Check } from '../checks';

/**
 * /health: the API process is up (no dependencies touched), for the container's health check.
 * /ready: the API can serve requests: Postgres and photo storage both answer.
 */
export function healthRoutes(opts: { version: string; startedAt: number; checks: Check[] }): FastifyPluginAsyncZod {
  return async (app) => {
    app.get('/health', { config: { logGroup: 'system' }, schema: { tags: ['system'], response: { 200: HealthResponse } } }, async () => ({
      status: 'ok' as const,
      version: opts.version,
      uptimeSeconds: Math.round((Date.now() - opts.startedAt) / 1000),
    }));

    app.get('/ready', { config: { logGroup: 'system' }, schema: { tags: ['system'], response: { 200: ReadyResponse, 503: ApiErrorBody } } }, async () => {
      const checks = await runChecks(opts.checks);
      if (checks.some((c) => !c.ok)) throw new AppError('SERVICE_UNAVAILABLE', { checks });
      return { status: 'ready' as const, checks };
    });
  };
}
