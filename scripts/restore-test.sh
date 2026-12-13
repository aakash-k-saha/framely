#!/usr/bin/env bash
# Backup restore test (PRD 9, milestone 7): dumps the database, restores the dump into a new database, and
# checks that every table came back with the same number of rows and that row-level security is still on.
# Local stack: ./scripts/restore-test.sh   Hosted: PGHOST/PGUSER/PGPASSWORD/PGDATABASE set, CONTAINER="" .
set -euo pipefail
CONTAINER="${CONTAINER-framely-postgres}"
DB="${PGDATABASE:-framely}"
USER_="${PGUSER:-framely}"
COPY="${DB}_restore_check"
run() { if [ -n "$CONTAINER" ]; then docker exec -i "$CONTAINER" "$@"; else "$@"; fi; }
count() { run psql -U "$USER_" -d "$1" -Atc "select string_agg(t || '=' || n, ' ' order by t) from (select relname as t, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I', relname), false, true, '')))[1]::text as n from pg_class where relkind = 'r' and relnamespace = 'public'::regnamespace) x"; }
rls() { run psql -U "$USER_" -d "$1" -Atc "select string_agg(relname, ',' order by relname) from pg_class where relrowsecurity and relnamespace = 'public'::regnamespace"; }

echo "Dumping $DB…"
run pg_dump -U "$USER_" -d "$DB" --format=custom --no-owner > /tmp/framely-backup.dump
echo "Restoring into $COPY…"
run psql -U "$USER_" -d "$DB" -qc "drop database if exists $COPY" -c "create database $COPY"
run pg_restore -U "$USER_" -d "$COPY" --no-owner --exit-on-error < /tmp/framely-backup.dump
before="$(count "$DB")"; after="$(count "$COPY")"
rls_before="$(rls "$DB")"; rls_after="$(rls "$COPY")"
run psql -U "$USER_" -d "$DB" -qc "drop database $COPY"
echo "rows:  $after"
echo "row-level security on: $rls_after"
if [ "$before" != "$after" ] || [ "$rls_before" != "$rls_after" ]; then
  echo "FAIL: the restored copy differs from the database."; echo "before: $before"; echo "rls before: $rls_before"; exit 1
fi
echo "PASS: the backup restores completely ($(wc -c < /tmp/framely-backup.dump) bytes)."
