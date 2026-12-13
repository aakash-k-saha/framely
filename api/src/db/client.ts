import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as schema from './schema';

export type Db = ReturnType<typeof createDb>['db'];

export function createDb(url: string) {
  const sql = postgres(url, { max: 10, idle_timeout: 30, connect_timeout: 5, onnotice: () => {} });
  return { sql, db: drizzle(sql, { schema }) };
}

/** Where the SQL migrations live: api/drizzle in the repo, /srv/drizzle in the image. */
export const MIGRATIONS_DIR = process.env.MIGRATIONS_DIR ?? fileURLToPath(new URL('../../drizzle', import.meta.url));

/**
 * Applies any new migrations. An advisory lock makes a second API instance wait instead of
 * running the same migration twice.
 */
export async function runMigrations(url: string, folder = MIGRATIONS_DIR) {
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`select pg_advisory_lock(72617261)`;
    await migrate(drizzle(sql), { migrationsFolder: folder });
  } finally {
    await sql`select pg_advisory_unlock(72617261)`.catch(() => {});
    await sql.end({ timeout: 5 });
  }
}
