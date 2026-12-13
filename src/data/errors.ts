import { ERROR_ACTIONS, ERRORS, type ErrorAction, type ErrorCode } from '@framely/shared';
import { z } from 'zod';

/**
 * The server's error shape, read loosely on purpose: a newer server may send a code this build
 * doesn't know yet, and its own title and message are still the right thing to show.
 */
const ServerError = z.object({
  error: z.object({
    code: z.string(),
    title: z.string(),
    message: z.string(),
    action: z.enum(ERROR_ACTIONS).catch('none'),
    retryable: z.boolean(),
    requestId: z.string().nullable().catch(null),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

/**
 * Every failure the app shows is one of these: the server's friendly error as it sent it, or one of
 * the same catalogue's entries made on the phone (no connection). Screens show `title` and
 * `message`, and offer the button that `action` names.
 */
export class ApiError extends Error {
  readonly code: ErrorCode | string;
  readonly title: string;
  readonly action: ErrorAction;
  readonly retryable: boolean;
  readonly status: number;
  readonly requestId: string | null;
  readonly details: Record<string, unknown> | undefined;

  constructor(init: { code: ErrorCode | string; title: string; message: string; action: ErrorAction; retryable: boolean; status: number; requestId: string | null; details?: Record<string, unknown> }) {
    super(init.message);
    this.name = 'ApiError';
    this.code = init.code;
    this.title = init.title;
    this.action = init.action;
    this.retryable = init.retryable;
    this.status = init.status;
    this.requestId = init.requestId;
    this.details = init.details;
  }

  /** An error the phone decides on itself, worded from the shared catalogue. */
  static local(code: ErrorCode, requestId: string | null = null, details?: Record<string, unknown>): ApiError {
    const e = ERRORS[code];
    return new ApiError({ code, title: e.title, message: e.message, action: e.action, retryable: e.retryable, status: e.status, requestId, details });
  }

  /** Reads the server's error body; anything unreadable is reported as a server error with its status. */
  static fromResponse(status: number, body: unknown, requestId: string | null): ApiError {
    const parsed = ServerError.safeParse(body);
    if (!parsed.success) return ApiError.local(status === 503 ? 'SERVICE_UNAVAILABLE' : 'SERVER_ERROR', requestId, { status });
    const e = parsed.data.error;
    return new ApiError({ ...e, status, requestId: e.requestId ?? requestId });
  }
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

let onUnexpected: (e: unknown, where: string) => void = () => {};
/** report.ts registers itself here, so this file needs no import of it. */
export function setUnexpectedErrorHandler(fn: (e: unknown, where: string) => void) {
  onUnexpected = fn;
}

/**
 * Turns anything thrown into an ApiError, so screens have one shape to show. Anything that isn't
 * already one is a problem on the phone: it is reported (PRD 8) and shown as APP_ERROR with its reason.
 */
export function asApiError(e: unknown, where = 'app'): ApiError {
  if (isApiError(e)) return e;
  onUnexpected(e, where);
  return ApiError.local('APP_ERROR', null, { reason: (e instanceof Error ? e.message : String(e)).slice(0, 300) });
}
