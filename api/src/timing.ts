import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Per-request time spent in the database and in storage, so each request's log line
 * shows where its time went (PRD 7.6). Code that calls Postgres or S3 wraps the call in
 * `timed('db', …)` or `timed('storage', …)`; nothing has to pass the request around.
 */
export interface RequestTimings {
  dbMs: number;
  storageMs: number;
}

const store = new AsyncLocalStorage<RequestTimings>();

export function runWithTimings<T>(timings: RequestTimings, fn: () => T): T {
  return store.run(timings, fn);
}

export async function timed<T>(kind: 'db' | 'storage', fn: () => Promise<T>): Promise<T> {
  const start = performance.now();
  try {
    return await fn();
  } finally {
    const t = store.getStore();
    if (t) t[kind === 'db' ? 'dbMs' : 'storageMs'] += performance.now() - start;
  }
}
