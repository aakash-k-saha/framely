/**
 * Publishes the content in src/content/source as a new release (PRD 7.4), only if it changed. Uploads
 * the pictures and fonts first.
 *   npm -w @framely/api run content:publish -- "what changed"
 *   docker exec framely-api node dist/publish.js "what changed"
 * Uses the API's own settings (api/.env or the container's environment). Runs the migrations first.
 */
import { ConfigError, loadConfig } from '../config';
import { createDb, runMigrations } from '../db/client';
import { createStorage } from '../storage';
import { contentBody, MIN_APP_VERSION } from './source';
import { createContentService, publishSource } from './service';

let config;
try {
  config = loadConfig(process.env, 'publish');
} catch (e) {
  console.error(e instanceof ConfigError ? e.message : e);
  process.exit(1);
}
await runMigrations(config.databaseUrl);
const { db, sql } = createDb(config.databaseUrl);
const storage = createStorage(config.s3);
try {
  const r = await publishSource({ releases: createContentService({ db }), storage }, contentBody(), MIN_APP_VERSION, process.argv[2]);
  console.log(r.published ? `Published content release ${r.version}.` : `No change: content release ${r.version} is already current.`);
} catch (e) {
  console.error(`Content was not published: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
  storage.destroy();
}
