import { AiRun } from '@framely/shared';
import type { AiRunReport } from '../core';
import { api } from './client';
import { getContent } from './content';
import { reportError } from './report';

/**
 * AI run records (PRD 7.6): every AI request the phone ran, with its task, time, token counts and
 * outcome, never the prompt or the reply. They are sent in batches every 30 seconds, or at once
 * when 20 are waiting or the app goes to the background.
 */
const BATCH = 20;
const EVERY_MS = 30_000;
/** At most this many wait while the server can't be reached; the oldest go first. */
const KEEP = 100;

let waiting: AiRun[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;
let sending: Promise<void> | null = null;

/** Called by the AI service for each request; model is the bundled model's name. */
export function recordAiRun(model: string, run: AiRunReport): void {
  const content = getContent();
  // A request can only run with a content release loaded (its prompts come from it).
  if (content.status !== 'ready') return;
  const parsed = AiRun.safeParse({ ...run, model, contentVersion: content.release.version });
  if (!parsed.success) {
    reportError(parsed.error, 'ai-runs');
    return;
  }
  waiting.push(parsed.data);
  if (waiting.length > KEEP) waiting = waiting.slice(-KEEP);
  if (waiting.length >= BATCH) void flushAiRuns();
  else timer ??= setTimeout(() => void flushAiRuns(), EVERY_MS);
}

/** Sends what is waiting. A failed send keeps the runs for the next try and is reported. */
export function flushAiRuns(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  sending ??= (async () => {
    const runs = waiting.slice(0, 100);
    if (!runs.length) return;
    try {
      await api('POST', '/ai/runs', { body: { runs } });
      waiting = waiting.slice(runs.length);
    } catch (e) {
      reportError(e, 'ai-runs');
      timer ??= setTimeout(() => void flushAiRuns(), EVERY_MS);
    } finally {
      sending = null;
    }
  })();
  return sending;
}

/** Sign-out: runs belong to the account that made them. */
export function forgetAiRuns(): void {
  waiting = [];
  if (timer) clearTimeout(timer);
  timer = null;
}
