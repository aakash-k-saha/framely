import { HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import postgres from 'postgres';
import type { DependencyCheck } from '@framely/shared';
import type { Config } from './config';
import { timed } from './timing';

/** A readiness check: resolves if the dependency answers, throws with a plain reason if not. */
export type Check = { name: string; run: () => Promise<void> };

export async function runChecks(checks: Check[], timeoutMs = 3000): Promise<DependencyCheck[]> {
  return Promise.all(
    checks.map(async (c) => {
      const start = performance.now();
      try {
        await Promise.race([c.run(), new Promise((_, reject) => setTimeout(() => reject(new Error(`no answer within ${timeoutMs} ms`)), timeoutMs))]);
        return { name: c.name, ok: true, ms: Math.round(performance.now() - start) };
      } catch (e) {
        return { name: c.name, ok: false, ms: Math.round(performance.now() - start), error: e instanceof Error ? e.message : String(e) };
      }
    }),
  );
}

/** The real dependencies: Postgres and the photo storage bucket. */
export function createDependencies(config: Config) {
  const sql = postgres(config.databaseUrl, { max: 10, idle_timeout: 30, connect_timeout: 5 });
  const s3 = new S3Client({
    endpoint: config.s3.endpoint,
    region: config.s3.region,
    forcePathStyle: config.s3.forcePathStyle,
    credentials: { accessKeyId: config.s3.accessKeyId, secretAccessKey: config.s3.secretAccessKey },
  });
  const checks: Check[] = [
    { name: 'database', run: () => timed('db', async () => void (await sql`select 1`)) },
    {
      name: 'storage',
      run: () =>
        timed('storage', async () => {
          try {
            await s3.send(new HeadBucketCommand({ Bucket: config.s3.bucket }));
          } catch (e) {
            const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
            throw new Error(status === 404 ? `bucket "${config.s3.bucket}" does not exist` : `storage did not answer (${status ?? (e as Error).message})`);
          }
        }),
    },
  ];
  return {
    sql,
    s3,
    checks,
    async close() {
      await sql.end({ timeout: 5 });
      s3.destroy();
    },
  };
}
