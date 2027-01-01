# Halaqat

Mosque circle (halaqa) management: attendance, recitations, points, levels, a reward store
and leagues, with every mosque kept fully separate.

- `apps/api`: NestJS + TypeORM + Postgres, served at `http://localhost:3001/api`
- `apps/web`: Next.js (Arabic and English), served at `http://localhost:3000`
- `packages/types`: enums and types shared by both

## Run it locally

You need Node 18+, pnpm 9, and either Docker or a Postgres 16 you run yourself.

```bash
pnpm dev:setup   # .env, packages, database, migrations and demo data
pnpm dev         # API and web together
```

`pnpm dev:setup` is safe to run again; it never deletes data. On the first run it makes a
`.env` from `.env.example` for local use, and push keys for the student's daily reminder when
the `.env` has none. When no database is listening on `DB_HOST:DB_PORT`
and Docker is running, it starts Postgres from `docker-compose.yml`.

Demo logins, all with the password `password123`:

| Account | Role |
| --- | --- |
| `admin@halaqat.test` | Admin of the demo mosque |
| `teacher@halaqat.test`, `teacher2@halaqat.test` | Teachers |
| `examiner@halaqat.test`, `supervisor@halaqat.test` | Examiner, supervisor |
| `admin2@halaqat.test`, `teacher3@halaqat.test` | Admin and teacher of the second mosque, "مسجد الرحمة" |

The demo data includes four weeks of sessions, attendance, recitations, points and leagues.

## Everyday commands

| Command | What it does |
| --- | --- |
| `pnpm db:reset` | Empties the database in `.env`, runs the migrations and loads the demo data again |
| `pnpm --filter @halaqat/api mosque:create "name"` | Adds a new mosque with its starter settings; with `ADMIN_EMAIL`, `ADMIN_NAME`, `ADMIN_PHONE` and `ADMIN_PASSWORD` exported it also makes the mosque's first admin (in Docker: `docker exec -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PHONE -e ADMIN_PASSWORD halaqat_api node dist/create-mosque.js "name"`; type the password with `read -s ADMIN_PASSWORD`) |
| `pnpm --filter @halaqat/api migration:generate` | Writes a migration after an entity change |
| `pnpm --filter @halaqat/api test` | API unit tests |
| `bash scripts/e2e/run-all.sh` | Full API checks on a throwaway database (`DB_NAME` must end in `_test`) |

Rules for contributors, including the checks to run before every push, are in
[`.claude/CLAUDE.md`](.claude/CLAUDE.md). What stays when something is deleted is in
[`docs/data-deletion.md`](docs/data-deletion.md).

## Before merging to main

`.github/workflows/ci.yml` deploys to the server on every push to `main`. A
production API now won't start without `TRUST_PROXY` (and its loopback
setting), and refuses calls from an nginx that doesn't send `X-Forwarded-For`. So before the first merge
either turn that deploy off, or set `TRUST_PROXY=1` and `API_BIND=127.0.0.1` in
the server's `.env` and have nginx send `X-Forwarded-For` (see `.env.example`).
The demo data is no longer loaded on start (`RUN_SEED`), so make the first
mosque and admin with `mosque:create`.
