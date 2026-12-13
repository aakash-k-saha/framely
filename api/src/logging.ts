import type { FastifyReply, FastifyRequest } from 'fastify';
import { HEADERS } from '@framely/shared';

/**
 * Which retention group a route's log lines belong to (PRD 7.6). The log collector turns this
 * into a Loki label, and Loki keeps each group for its own number of days.
 * Every route must name one in its `config.logGroup`.
 */
export const LOG_GROUPS = ['system', 'read', 'write', 'auth', 'upload', 'ai', 'client', 'audit'] as const;
export type LogGroup = (typeof LOG_GROUPS)[number];

declare module 'fastify' {
  interface FastifyContextConfig {
    logGroup?: LogGroup;
  }
  interface FastifyRequest {
    timings: import('./timing').RequestTimings;
    /** Set by the auth hook for signed-in routes. */
    userId: string | null;
    user: typeof import('./db/schema').users.$inferSelect;
    session: typeof import('./db/schema').sessions.$inferSelect;
  }
  interface FastifyReply {
    /** The error code sent, if any, for the request's log line. */
    errorCode: string | null;
  }
}

/** Headers that must never reach a log line. */
export const REDACT_PATHS = ['req.headers.authorization', 'req.headers.cookie', 'headers.authorization', 'headers.cookie'];

const ID_PATTERN = /^[A-Za-z0-9_.:-]{1,64}$/;

/** Keeps a caller's request id if it is safe to log, otherwise makes a new one. */
export function requestIdFrom(header: string | string[] | undefined, make: () => string): string {
  return typeof header === 'string' && ID_PATTERN.test(header) ? header : make();
}

function header(req: FastifyRequest, name: string): string | null {
  const v = req.headers[name];
  return typeof v === 'string' && v.length <= 128 ? v : null;
}

const toInt = (v: unknown): number | null => {
  const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) ? n : null;
};

/** The one log line written for every API call. */
export function requestLogLine(req: FastifyRequest, reply: FastifyReply) {
  return {
    kind: 'request',
    requestId: req.id,
    logGroup: req.routeOptions.config?.logGroup ?? 'system',
    method: req.method,
    route: req.routeOptions.url ?? 'unmatched',
    path: req.url.split('?')[0],
    status: reply.statusCode,
    durationMs: Math.round(reply.elapsedTime * 10) / 10,
    dbMs: Math.round(req.timings.dbMs * 10) / 10,
    storageMs: Math.round(req.timings.storageMs * 10) / 10,
    reqBytes: toInt(req.headers['content-length']),
    resBytes: toInt(reply.getHeader('content-length')),
    userId: req.userId,
    deviceId: header(req, HEADERS.deviceId),
    appVersion: header(req, HEADERS.appVersion),
    errorCode: reply.errorCode,
  };
}
