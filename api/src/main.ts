import { buildApp } from './app';
import { createGoogleVerifier } from './auth/google';
import { createSmtpMailer } from './auth/mailer';
import { createAuthService } from './auth/service';
import { createDependencies } from './checks';
import { ConfigError, loadConfig } from './config';
import { createDb, runMigrations } from './db/client';
import { startJobs } from './jobs';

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
  await runMigrations(config.databaseUrl);
  const deps = createDependencies(config);
  const { db, sql } = createDb(config.databaseUrl);
  const auth = createAuthService({
    db,
    mailer: createSmtpMailer(config.smtpUrl, config.mailFrom),
    google: createGoogleVerifier(config.googleClientIds),
    secret: config.authSecret,
  });
  const app = await buildApp({ version: config.version, env: config.env, logLevel: config.logLevel, checks: deps.checks, accounts: { auth, db }, webPreviewOrigins: config.webPreviewOrigins });
  const jobs = await startJobs(config.databaseUrl, auth, app.log);

  const stop = async (signal: string) => {
    app.log.info({ kind: 'lifecycle', signal }, 'stopping');
    await app.close();
    await jobs.stop();
    await sql.end({ timeout: 5 });
    await deps.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));

  await app.listen({ port: config.port, host: config.host });
  app.log.info({ kind: 'lifecycle', port: config.port, env: config.env, googleSignIn: config.googleClientIds.length > 0 }, 'listening');
}

main().catch((e) => {
  console.error('The API stopped while starting:', e);
  process.exit(1);
});
