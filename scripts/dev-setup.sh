#!/usr/bin/env bash
# One command to get Halaqat running locally: `pnpm dev:setup`, then `pnpm dev`.
#
# Safe to run again: it never drops data. It
#   1. makes a local .env from .env.example if there is none,
#   2. installs packages,
#   3. starts Postgres in Docker when the database is on this machine and Docker is there,
#   4. builds the shared types, runs the migrations and loads the demo data.
# To start the database over, run `pnpm db:reset` instead.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT"

step() { printf '\n\033[1m%s\033[0m\n' "$1"; }

if [ ! -f .env ]; then
  step "1/5 Making a local .env from .env.example"
  secret=$(node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))')
  sed -e 's/^NODE_ENV=.*/NODE_ENV=development/' \
      -e 's/^POSTGRES_HOST=.*/POSTGRES_HOST=localhost/' \
      -e 's/^DB_HOST=.*/DB_HOST=localhost/' \
      -e "s/^JWT_SECRET=.*/JWT_SECRET=$secret/" \
      .env.example > .env
else
  step "1/5 Using the existing .env"
fi
set -a; . ./.env; set +a
if [ "${NODE_ENV:-}" = "production" ]; then
  echo "This .env says NODE_ENV=production. Set NODE_ENV=development for a local setup."; exit 1
fi

step "2/5 Installing packages"
pnpm install --frozen-lockfile

# Push keys for the student's daily reminder, once (a local .env made before them gets them too)
if [ -z "${VAPID_PUBLIC_KEY:-}" ] || [ -z "${VAPID_PRIVATE_KEY:-}" ]; then
  keys=$(cd apps/api && node -e "const k=require('web-push').generateVAPIDKeys();console.log(k.publicKey+' '+k.privateKey)")
  pub=${keys% *}; priv=${keys#* }
  grep -q '^VAPID_PUBLIC_KEY=' .env || printf '\nVAPID_PUBLIC_KEY=\n' >> .env
  grep -q '^VAPID_PRIVATE_KEY=' .env || printf '\nVAPID_PRIVATE_KEY=\n' >> .env
  sed -i.bak -e "s|^VAPID_PUBLIC_KEY=.*|VAPID_PUBLIC_KEY=$pub|" -e "s|^VAPID_PRIVATE_KEY=.*|VAPID_PRIVATE_KEY=$priv|" .env && rm -f .env.bak
  set -a; . ./.env; set +a
  echo "Made push keys for the daily reminder"
fi

step "3/5 Database"
port_open() { node -e 'const s=require("net").connect(+process.argv[2],process.argv[1]);s.on("connect",()=>process.exit(0));s.on("error",()=>process.exit(1));setTimeout(()=>process.exit(1),1500)' "${DB_HOST:-localhost}" "${DB_PORT:-5432}"; }
compose=""
if docker info >/dev/null 2>&1; then
  if docker compose version >/dev/null 2>&1; then compose="docker compose"
  elif command -v docker-compose >/dev/null 2>&1; then compose="docker-compose"; fi
fi
if port_open; then
  echo "Using the Postgres already running at ${DB_HOST:-localhost}:${DB_PORT:-5432}."
elif [ -n "$compose" ] && [ -n "${POSTGRES_USER:-}" ] && { [ "${DB_HOST:-localhost}" = localhost ] || [ "${DB_HOST:-}" = 127.0.0.1 ]; }; then
  $compose up -d postgres
  printf 'Waiting for Postgres'
  ready=""
  for _ in $(seq 1 60); do
    if $compose exec -T postgres pg_isready -U "${POSTGRES_USER}" -d "${POSTGRES_DB}" >/dev/null 2>&1; then ready=1; echo " ready"; break; fi
    printf '.'; sleep 1
  done
  if [ -z "$ready" ]; then
    echo; echo "Postgres didn't start within a minute. See: $compose logs postgres"; exit 1
  fi
else
  echo "No database at ${DB_HOST:-localhost}:${DB_PORT:-5432}. Start Docker (it runs Postgres from docker-compose.yml"
  echo "using the POSTGRES_* values in .env), or start your own Postgres and set DB_* in .env, then run this again."
  exit 1
fi

step "4/5 Shared types and migrations"
pnpm --filter @halaqat/types build
cd apps/api
if ! ext_out=$(pnpm typeorm query 'create extension if not exists "uuid-ossp"' 2>&1); then
  echo "$ext_out" | tail -5
  echo "The database step failed (see above). With your own Postgres: create ${DB_NAME:-halaqat_db} first"
  echo "(createdb ${DB_NAME:-halaqat_db}), check DB_* in .env, and make sure the user may create extensions."
  exit 1
fi
pnpm migration:run

step "5/5 Demo data"
pnpm seed

cat <<'DONE'

Ready. Start the app with:  pnpm dev
  Web: http://localhost:3000   API: http://localhost:3001/api   API docs: http://localhost:3001/api/docs
  Logins (password password123): admin@ teacher@ teacher2@ examiner@ supervisor@ halaqat.test
  Second demo mosque: admin2@ teacher3@ halaqat.test
DONE
