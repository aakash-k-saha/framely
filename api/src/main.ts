import { buildApp } from './app';
import { createGoogleVerifier } from './auth/google';
import { createSmtpMailer } from './auth/mailer';
import { createAuthService } from './auth/service';
import { createDependencies } from './checks';
import { ConfigError, loadConfig } from './config';
import { createDb, runMigrations } from './db/client';
import pino from 'pino';
import { createAiRunService } from './ai/service';
import { createContentService } from './content/service';
import { createDesignService } from './designs/service';
import { createEvents } from './events';
import { createJobs } from './jobs';
import { createPhotoService } from './photos/service';
import { createStorage } from './storage';
import { startCrashReporting } from './crash';

declare const API_VERSION: string | undefined;

async function main() {
  let config;
  try {
    config = loadConfig(process.env, typeof API_VERSION === 'string' ? API_VERSION : (process.env.npm_package_version ?? 'dev'));
  } catch (e) {
    if (e instanceof ConfigError) {
      console.error(e.message);
      process.exit(1);
    }
    throw e;
  }
  const report = startCrashReporting(config.sentryDsn, config.version, config.env);
  await runMigrations(config.databaseUrl);
  const deps = createDependencies(config);
  // Owner pool: sign-in, jobs across accounts, the change stream. App pool: account data, under row-level security.
  const { db, sql } = createDb(config.databaseUrl);
  const { db: appDb, sql: appSql } = createDb(config.databaseUrl, { as: 'app' });
  const auth = createAuthService({
    db,
    mailer: createSmtpMailer(config.smtpUrl, config.mailFrom),
    google: createGoogleVerifier(config.googleClientIds),
    secret: config.authSecret,
  });
  const log = pino({ level: config.logLevel, base: { service: 'api', version: config.version } });
  const jobs = await createJobs(config.databaseUrl, log, report);
  const events = await createEvents(sql);
  const storage = createStorage(config.s3);
  const designs = createDesignService({ db: appDb, systemDb: db, events });
  const aiRuns = createAiRunService({ db: appDb, systemDb: db });
  const photos = createPhotoService({ db: appDb, systemDb: db, storage, events, enqueue: jobs.enqueuePhoto });
  const app = await buildApp({
    version: config.version, env: config.env, logLevel: config.logLevel, checks: deps.checks,
    accounts: { auth, db }, content: { designs, photos, events, storage, aiRuns, appDb }, releases: { service: createContentService({ db }), storage }, webPreviewOrigins: config.webPreviewOrigins, operator: config.operator, trustProxyHops: config.trustProxyHops,
    onUnexpectedError: report ? (err, requestId, userId) => report(err, { requestId, userId }) : undefined,
  });
  await jobs.work({ auth, designs, photos, aiRuns });

  const stop = async (signal: string) => {
    app.log.info({ kind: 'lifecycle', signal }, 'stopping');
    await app.close();
    await jobs.stop();
    await events.close();
    storage.destroy();
    await sql.end({ timeout: 5 });
    await appSql.end({ timeout: 5 });
    await deps.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));

  await app.listen({ port: config.port, host: config.host });
  app.log.info({ kind: 'lifecycle', port: config.port, env: config.env, googleSignIn: config.googleClientIds.length > 0, crashReporting: report !== null }, 'listening');
}

main().catch((e) => {
  console.error('The API stopped while starting:', e);
  process.exit(1);
});
