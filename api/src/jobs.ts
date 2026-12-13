import { PgBoss } from 'pg-boss';
import type { FastifyBaseLogger } from 'fastify';
import type { AuthService } from './auth/service';

const PURGE = 'purge-deleted-accounts';

/** Background jobs, queued in Postgres (pg-boss). For now: removing accounts after their 7-day grace period, hourly. */
export async function startJobs(databaseUrl: string, auth: AuthService, log: FastifyBaseLogger) {
  const boss = new PgBoss(databaseUrl);
  boss.on('error', (err) => log.error({ kind: 'error', err }, 'job queue error'));
  await boss.start();
  await boss.createQueue(PURGE);
  await boss.schedule(PURGE, '17 * * * *');
  await boss.work(PURGE, async () => {
    const ids = await auth.purgeDeletedAccounts();
    log.info({ kind: 'job', logGroup: 'audit', job: PURGE, deletedAccounts: ids.length }, 'job done');
  });
  return { stop: () => boss.stop({ graceful: true }) };
}
