import { Writable } from 'node:stream';
import { buildApp } from '../src/app';
import type { Check } from '../src/checks';

/** Builds the app with fake checks and captures every log line it writes. */
export async function testApp(checks: Check[] = [], extra: Partial<Parameters<typeof buildApp>[0]> = {}) {
  const lines: Record<string, unknown>[] = [];
  const logStream = new Writable({
    write(chunk, _enc, cb) {
      for (const l of String(chunk).split('\n')) if (l.trim()) lines.push(JSON.parse(l));
      cb();
    },
  });
  const app = await buildApp({ version: '1.2.3', env: 'test', logLevel: 'info', checks, logStream, ...extra });
  return { app, lines, requestLines: () => lines.filter((l) => l.kind === 'request') };
}

export const okCheck = (name: string): Check => ({ name, run: async () => {} });
export const failingCheck = (name: string, reason: string): Check => ({ name, run: async () => { throw new Error(reason); } });
