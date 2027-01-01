#!/usr/bin/env bash
# Full API check on a throwaway database:
# fresh DB -> migrations -> seed -> build -> start API -> api-flow + tenant-flow -> stop API.
# Reads DB settings from the repo-root .env. Refuses to run unless DB_NAME ends in _test,
# because it drops and recreates that database.
set -u
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
set -a; . "$ROOT/.env"; set +a
case "${DB_NAME:-}" in *_test) ;; *) echo "DB_NAME must end in _test (got '${DB_NAME:-}'); this script drops it."; exit 1;; esac
# An API already on the port (pnpm dev) would answer instead of the test build,
# and the flows would change the dev database
if curl -s -o /dev/null "http://127.0.0.1:${PORT:-3001}/api"; then
  echo "Something already answers on port ${PORT:-3001}; stop it (for example pnpm dev) and run this again."
  exit 1
fi
export PGPASSWORD="${DB_PASSWORD:-}"
export TMP_DIR=$(mktemp -d)
# Every psql session keeps times in UTC, as the API does (common/utils/utc-clock.ts)
PG="env PGTZ=UTC psql -h ${DB_HOST:-127.0.0.1} -p ${DB_PORT:-5432} -U ${DB_USER:-postgres}"
$PG -d postgres -c "drop database if exists $DB_NAME" -c "create database $DB_NAME" >/dev/null || exit 1
$PG -d "$DB_NAME" -c 'create extension if not exists "uuid-ossp"' >/dev/null
pnpm --filter @halaqat/types build >"$TMP_DIR/types.log" 2>&1 || { echo "TYPES BUILD FAILED"; tail -5 "$TMP_DIR/types.log"; exit 1; }
cd "$ROOT/apps/api"
pnpm migration:run >"$TMP_DIR/mig.log" 2>&1 || { echo "MIGRATIONS FAILED"; tail -5 "$TMP_DIR/mig.log"; exit 1; }
pnpm seed >"$TMP_DIR/seed.log" 2>&1 || { echo "SEED FAILED"; tail -5 "$TMP_DIR/seed.log"; exit 1; }
pnpm build >"$TMP_DIR/build.log" 2>&1 || { echo "BUILD FAILED"; tail -5 "$TMP_DIR/build.log"; exit 1; }
# A login limit high enough for the flows' own logins, whatever .env says;
# tenant-flow uses it up at the end.
export LOGIN_THROTTLE_LIMIT=30
# No push keys, whatever .env says (pnpm dev:setup makes some): the flows start
# one with throwaway keys themselves where they need it
export VAPID_PUBLIC_KEY= VAPID_PRIVATE_KEY=
node dist/main >"$TMP_DIR/api.log" 2>&1 &
APIPID=$!
for _ in $(seq 1 60); do curl -s -o /dev/null "http://127.0.0.1:${PORT:-3001}/api" && break; sleep 1; done
if ! kill -0 $APIPID 2>/dev/null || ! curl -s -o /dev/null "http://127.0.0.1:${PORT:-3001}/api"; then
  echo "THE API DID NOT START"; tail -20 "$TMP_DIR/api.log"; kill $APIPID 2>/dev/null; exit 1
fi
export API="http://127.0.0.1:${PORT:-3001}/api"
bash "$ROOT/scripts/e2e/api-flow.sh"; R1=$?
bash "$ROOT/scripts/e2e/tenant-flow.sh"; R2=$?
kill $APIPID; wait $APIPID 2>/dev/null
# Errors the API logged are shown to look at; a refused request logs as a
# warning, so these are unexpected ones, but the checks above decide the result
grep -iE "\bERROR\b" "$TMP_DIR/api.log" | head -5
exit $(( R1 || R2 ))
