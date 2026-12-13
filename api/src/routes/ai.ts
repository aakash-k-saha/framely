import rateLimit from '@fastify/rate-limit';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { AiRunsRequest, ApiErrorBody, ClientErrorsRequest } from '@framely/shared';
import type { AiRunService } from '../ai/service';
import type { AuthService } from '../auth/service';
import { deviceOf, requireAuth } from './requireAuth';

/** POST /ai/runs: the app reports its AI requests in batches (PRD 7.2, 7.6). */
export function aiRoutes(auth: AuthService, runs: AiRunService): FastifyPluginAsyncZod {
  return async (app) => {
    await app.register(rateLimit, { max: 300, timeWindow: '15 minutes', errorResponseBuilder: (_req, ctx) => Object.assign(new Error('rate limited'), { statusCode: 429, retryAfterSeconds: Math.ceil(ctx.ttl / 1000) }) });
    requireAuth(app, auth);
    app.post('/ai/runs', { config: { logGroup: 'ai' as const }, schema: { tags: ['ai'], body: AiRunsRequest, response: { 204: z.null(), 400: ApiErrorBody, 401: ApiErrorBody, 429: ApiErrorBody } } }, async (req, reply) => {
      await runs.record(req.user.id, deviceOf(req.headers), req.body.runs);
      req.log.info({ kind: 'ai_runs', logGroup: 'ai', userId: req.user.id, runs: req.body.runs.map((r) => ({ task: r.task, model: r.model, contentVersion: r.contentVersion, ms: r.ms, promptTokens: r.promptTokens, replyTokens: r.replyTokens, outcome: r.outcome, errorCode: r.errorCode })) }, 'ai runs');
      return reply.status(204).send(null);
    });
  };
}

/**
 * POST /client/errors: errors the app caught but had no screen to show them on (PRD 8). They are only
 * logged, in the `client` group, with the account and device, and kept as long as the logs (90 days).
 */
export function clientErrorRoutes(auth: AuthService): FastifyPluginAsyncZod {
  return async (app) => {
    await app.register(rateLimit, { max: 120, timeWindow: '15 minutes', errorResponseBuilder: (_req, ctx) => Object.assign(new Error('rate limited'), { statusCode: 429, retryAfterSeconds: Math.ceil(ctx.ttl / 1000) }) });
    requireAuth(app, auth);
    app.post('/client/errors', { config: { logGroup: 'client' as const }, schema: { tags: ['client'], body: ClientErrorsRequest, response: { 204: z.null(), 400: ApiErrorBody, 401: ApiErrorBody, 429: ApiErrorBody } } }, async (req, reply) => {
      // The report's own reference id is the failed request's, so it is logged as errorRequestId.
      for (const { requestId, ...e } of req.body.errors) req.log.warn({ kind: 'client_error', logGroup: 'client', userId: req.user.id, deviceId: deviceOf(req.headers), errorRequestId: requestId, ...e }, `client error ${e.code} in ${e.where}`);
      return reply.status(204).send(null);
    });
  };
}
