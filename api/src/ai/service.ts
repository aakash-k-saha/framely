import { lt } from 'drizzle-orm';
import type { AiRun } from '@framely/shared';
import { asUser, scoped, type Db } from '../db/client';
import { aiRuns } from '../db/schema';
import { timed } from '../timing';

/** AI run records are kept 90 days (PRD 7.6). */
export const AI_RUN_DAYS = 90;

/** Records of the AI requests the app made (PRD 7.2): task, model, release, time, tokens, outcome. Never prompts or replies. */
export function createAiRunService({ db: appDb, systemDb, now = () => new Date() }: { db: Db; systemDb: Db; now?: () => Date }) {
  const db = scoped(appDb);
  return {
    record: (userId: string, deviceId: string | null, runs: AiRun[]): Promise<void> => asUser(appDb, userId, async () => {
      await timed('db', () =>
        db.insert(aiRuns).values(runs.map((r) => ({ userId, deviceId, task: r.task, model: r.model, contentVersion: r.contentVersion, ms: r.ms, promptTokens: r.promptTokens, replyTokens: r.replyTokens, outcome: r.outcome, errorCode: r.errorCode, ranAt: new Date(r.ranAt) }))),
      );
    }),
    /** Removes records older than 90 days, across accounts. Returns how many. */
    async purgeOld(): Promise<number> {
      const rows = await systemDb.delete(aiRuns).where(lt(aiRuns.ranAt, new Date(now().getTime() - AI_RUN_DAYS * 86_400_000))).returning({ id: aiRuns.id });
      return rows.length;
    },
  };
}

export type AiRunService = ReturnType<typeof createAiRunService>;
