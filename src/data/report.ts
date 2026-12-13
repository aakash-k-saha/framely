import type { ClientErrorReport } from '@framely/shared';
import { api } from './client';
import { isApiError, setUnexpectedErrorHandler } from './errors';

/**
 * Errors the app caught but has no screen to show them on (PRD 8: no error is hidden). Each one is
 * logged on the phone and sent to the server's `client` log with its code and reference id, in
 * batches; while the server can't be reached they wait (the newest 50).
 */
const KEEP = 50;
const EVERY_MS = 30_000;

let waiting: ClientErrorReport[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let sending = false;

/** where: a short name for the feature, e.g. "photo-reading". */
export function reportError(e: unknown, where: string): void {
  const err = e instanceof Error ? e : new Error(String(e));
  const code = isApiError(e) ? String(e.code) : typeof (e as { code?: unknown })?.code === 'string' ? (e as { code: string }).code : err.name;
  const report: ClientErrorReport = {
    code: code.slice(0, 60) || 'Error',
    requestId: isApiError(e) ? e.requestId : null,
    where: where.slice(0, 80),
    message: err.message.slice(0, 500),
    stack: err.stack ? err.stack.slice(0, 4000) : null,
    at: new Date().toISOString(),
  };
  console.warn(`[framely] ${report.where}: ${report.code} ${report.message}${report.requestId ? ` (reference ${report.requestId})` : ''}`);
  waiting.push(report);
  if (waiting.length > KEEP) waiting = waiting.slice(-KEEP);
  timer ??= setTimeout(() => void flushErrors(), 2000);
}

// Every error turned into APP_ERROR for a screen is reported too.
setUnexpectedErrorHandler(reportError);

/** Sends what is waiting; a failed send tries again later (and is only logged on the phone, to avoid a loop). */
export async function flushErrors(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (sending || !waiting.length) return;
  sending = true;
  const errors = waiting.slice(0, 50);
  try {
    await api('POST', '/client/errors', { body: { errors } });
    waiting = waiting.slice(errors.length);
  } catch (e) {
    console.warn(`[framely] error reports not sent yet: ${isApiError(e) ? e.code : String(e)}`);
    timer ??= setTimeout(() => void flushErrors(), EVERY_MS);
  } finally {
    sending = false;
  }
}

/** Sign-out: reports belong to the account that made them. */
export function forgetErrors(): void {
  waiting = [];
  if (timer) clearTimeout(timer);
  timer = null;
}
