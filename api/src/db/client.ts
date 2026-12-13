import { AsyncLocalStorage } from 'node:async_hooks';
import { fileURLToPath } from 'node:url';
import { sql as q } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import postgres from 'postgres';
import * as schema from './schema';

export type Db = ReturnType<typeof createDb>['db'];

/** The role requests run as (migration 0004): row-level security limits it to one account's rows. */
export const APP_ROLE = 'framely_app';

/**
 * A connection pool. `as: 'app'` connects as APP_ROLE, for requests; `as: 'owner'` (the default) keeps
 * the login role, for migrations, jobs that work across accounts, and the change stream.
 */
export function createDb(url: string, { as = 'owner', max = 10 }: { as?: 'app' | 'owner'; max?: number } = {}) {
  const sql = postgres(url, { max, idle_timeout: 30, connect_timeout: 5, onnotice: () => {}, connection: as === 'app' ? { role: APP_ROLE } : {} });
  return { sql, db: drizzle(sql, { schema }) };
}

type Scope = { db: Db; userId: string | null; afterCommit: (() => Promise<unknown>)[] };
const scope = new AsyncLocalStorage<Scope>();

/**
 * The database for code that runs inside `asUser` or `asSystem`: every query goes to that scope's
 * transaction. Outside a scope it is the pool itself, where APP_ROLE sees no account's rows.
 */
export function scoped(base: Db): Db {
  return new Proxy(base, {
    get(target, prop) {
      const cur = scope.getStore()?.db ?? target;
      const v = Reflect.get(cur, prop, cur) as unknown;
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(cur) : v;
    },
  });
}

async function run<T>(base: Db, userId: string | null, fn: () => Promise<T>): Promise<T> {
  const cur = scope.getStore();
  if (cur && cur.userId === userId) return fn();
  const after: Scope['afterCommit'] = [];
  const out = await base.transaction(async (tx) => {
    if (userId) await tx.execute(q`select set_config('app.user_id', ${userId}, true)`);
    return scope.run({ db: tx as unknown as Db, userId, afterCommit: after }, fn);
  });
  for (const f of after) await f();
  return out;
}

/** Runs fn in one transaction that can only see and write this account's rows (APP_ROLE pool). */
export const asUser = <T>(appDb: Db, userId: string, fn: () => Promise<T>) => run(appDb, userId, fn);

/** Runs fn in one transaction on the owner pool, across accounts: for jobs only. */
export const asSystem = <T>(ownerDb: Db, fn: () => Promise<T>) => run(ownerDb, null, fn);

/** Runs fn once the current transaction has committed (at once outside one), so other devices never hear of a change before they can read it. */
export function afterCommit(fn: () => Promise<unknown>): Promise<void> {
  const cur = scope.getStore();
  if (cur) cur.afterCommit.push(fn);
  else return fn().then(() => undefined);
  return Promise.resolve();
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
