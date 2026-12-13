/**
 * Publishes the content in src/content/source as a new release (PRD 7.4), only if it changed.
 *   npm -w @framely/api run content:publish -- "what changed"
 *   docker compose exec api node dist/publish.js "what changed"
 * Needs DATABASE_URL. Runs the migrations first, so it works on a fresh database.
 */
import { createDb, runMigrations } from '../db/client';
import { contentBody, MIN_APP_VERSION } from './source';
import { createContentService } from './service';

const url = process.env.DATABASE_URL;
if (!url) {
  console.error('DATABASE_URL is not set.');
  process.exit(1);
}
await runMigrations(url);
const { db, sql } = createDb(url);
try {
  const r = await createContentService({ db }).publish(contentBody(), MIN_APP_VERSION, process.argv[2]);
  console.log(r.published ? `Published content release ${r.version}.` : `No change: content release ${r.version} is already current.`);
} catch (e) {
  console.error(`Content was not published: ${e instanceof Error ? e.message : String(e)}`);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
