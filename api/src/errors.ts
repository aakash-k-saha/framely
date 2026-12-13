import type { FastifyError, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors } from 'fastify-type-provider-zod';
import { ERRORS, type ApiErrorBody, type ErrorCode } from '@framely/shared';

/** Throw this from a route to answer with one of the shared error codes. */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    readonly details?: Record<string, unknown>,
    /** For the log only; never sent to the app. */
    readonly cause?: unknown,
  ) {
    super(code);
    this.name = 'AppError';
  }
}

export function errorBody(code: ErrorCode, requestId: string, details?: Record<string, unknown>): ApiErrorBody {
  const d = ERRORS[code];
  return { error: { code, title: d.title, message: d.message, action: d.action, retryable: d.retryable, requestId, ...(details ? { details } : {}) } };
}

function send(reply: FastifyReply, req: FastifyRequest, code: ErrorCode, details?: Record<string, unknown>) {
  reply.errorCode = code;
  return reply.status(ERRORS[code].status || 500).send(errorBody(code, req.id, details));
}

/**
 * Every failure leaves the API in the shared error shape, with the request id the app shows
 * in its Details section. Unexpected errors are logged with their stack; the app gets
 * SERVER_ERROR and never the internal message.
 */
/** onUnexpected: told about every error that isn't one of ours (crash reporting, D-15). */
export function registerErrorHandling(app: FastifyInstance, onUnexpected?: (err: unknown, requestId: string, userId: string | null) => void) {
  app.setNotFoundHandler((req, reply) => send(reply, req, 'NOT_FOUND', { method: req.method, path: req.url.split('?')[0] }));

  app.setErrorHandler((err: FastifyError | AppError, req, reply) => {
    if (err instanceof AppError) {
      if (err.cause) req.log.warn({ kind: 'error', requestId: req.id, code: err.code, err: err.cause }, err.code);
      return send(reply, req, err.code, err.details);
    }
    if (hasZodFastifySchemaValidationErrors(err)) {
      const fields = err.validation.map((v) => ({ field: v.instancePath.replace(/^\//, '').replace(/\//g, '.') || '(body)', problem: v.message ?? 'invalid' }));
      return send(reply, req, 'VALIDATION_FAILED', { in: err.validationContext, fields });
    }
    if ((err as FastifyError).code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE' || (err as FastifyError).code === 'FST_ERR_CTP_EMPTY_JSON_BODY' || (err as FastifyError).statusCode === 400) {
      return send(reply, req, 'VALIDATION_FAILED', { reason: err.message });
    }
    if ((err as FastifyError).statusCode === 429) {
      const retryAfterSeconds = (err as { retryAfterSeconds?: number }).retryAfterSeconds;
      return send(reply, req, 'RATE_LIMITED', retryAfterSeconds ? { retryAfterSeconds } : undefined);
    }
    req.log.error({ kind: 'error', requestId: req.id, err }, 'unexpected error');
    onUnexpected?.(err, req.id, req.userId);
    return send(reply, req, 'SERVER_ERROR');
  });
}
