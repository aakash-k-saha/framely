import { buildApp } from './app';
import { createDependencies } from './checks';
import { ConfigError, loadConfig } from './config';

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
  const deps = createDependencies(config);
  const app = await buildApp({ version: config.version, env: config.env, logLevel: config.logLevel, checks: deps.checks });

  const stop = async (signal: string) => {
    app.log.info({ kind: 'lifecycle', signal }, 'stopping');
    await app.close();
    await deps.close();
    process.exit(0);
  };
  process.on('SIGTERM', () => void stop('SIGTERM'));
  process.on('SIGINT', () => void stop('SIGINT'));

  await app.listen({ port: config.port, host: config.host });
  app.log.info({ kind: 'lifecycle', port: config.port, env: config.env }, 'listening');
}

main().catch((e) => {
  console.error('The API stopped while starting:', e);
  process.exit(1);
});
