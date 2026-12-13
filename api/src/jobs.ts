import { PgBoss } from 'pg-boss';
import type { FastifyBaseLogger } from 'fastify';
import type { AiRunService } from './ai/service';
import type { AuthService } from './auth/service';
import type { DesignService } from './designs/service';
import type { PhotoService } from './photos/service';

const PURGE_ACCOUNTS = 'purge-deleted-accounts';
const PURGE_DESIGNS = 'purge-deleted-designs';
const PROCESS_PHOTO = 'process-photo';
const PURGE_AI_RUNS = 'purge-old-ai-runs';
const PURGE_PHOTOS = 'purge-unused-photos';

/** Background jobs, queued in Postgres (pg-boss). Started before the services, which queue work into it. */
export async function createJobs(databaseUrl: string, log: FastifyBaseLogger) {
  const boss = new PgBoss(databaseUrl);
  boss.on('error', (err) => log.error({ kind: 'error', err }, 'job queue error'));
  await boss.start();
  for (const q of [PURGE_ACCOUNTS, PURGE_DESIGNS, PURGE_AI_RUNS, PURGE_PHOTOS]) await boss.createQueue(q);
  // A photo that fails three times stays failed and shows its error with Retry in the app.
  await boss.createQueue(PROCESS_PHOTO, { retryLimit: 2, retryDelay: 10, retryBackoff: true });

  return {
    enqueuePhoto: async (photoId: string) => void (await boss.send(PROCESS_PHOTO, { photoId })),

    async work({ auth, designs, photos, aiRuns }: { auth: AuthService; designs: DesignService; photos: PhotoService; aiRuns: AiRunService }) {
      await boss.schedule(PURGE_ACCOUNTS, '17 * * * *');
      await boss.work(PURGE_ACCOUNTS, async () => {
        const ids = await auth.purgeDeletedAccounts((userIds) => photos.removeAllOf(userIds));
        log.info({ kind: 'job', logGroup: 'audit', job: PURGE_ACCOUNTS, deletedAccounts: ids.length }, 'job done');
      });
      await boss.schedule(PURGE_DESIGNS, '37 3 * * *');
      await boss.work(PURGE_DESIGNS, async () => {
        const n = await designs.purgeDeleted();
        log.info({ kind: 'job', logGroup: 'write', job: PURGE_DESIGNS, removedDesigns: n }, 'job done');
      });
      await boss.schedule(PURGE_AI_RUNS, '47 3 * * *');
      await boss.work(PURGE_AI_RUNS, async () => {
        const n = await aiRuns.purgeOld();
        log.info({ kind: 'job', logGroup: 'ai', job: PURGE_AI_RUNS, removedRuns: n }, 'job done');
      });
      await boss.schedule(PURGE_PHOTOS, '57 3 * * *');
      await boss.work(PURGE_PHOTOS, async () => {
        const n = await photos.purgeUnused();
        log.info({ kind: 'job', logGroup: 'upload', job: PURGE_PHOTOS, removedPhotos: n }, 'job done');
      });
      // Two photos at a time: a 48 MP photo needs about 200 MB while it is resized.
      await boss.work<{ photoId: string }>(PROCESS_PHOTO, { batchSize: 1, localConcurrency: 2 }, async ([job]) => {
        const start = performance.now();
        await photos.process(job!.data.photoId);
        log.info({ kind: 'job', logGroup: 'upload', job: PROCESS_PHOTO, photoId: job!.data.photoId, durationMs: Math.round(performance.now() - start) }, 'job done');
      });
    },

    stop: () => boss.stop({ graceful: true }),
  };
}
