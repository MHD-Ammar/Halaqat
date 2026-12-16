# Halaqat: rules for Claude

Mosque (halaqa) management: pnpm + Turbo monorepo.
- `apps/api`: NestJS + TypeORM + Postgres, `SnakeNamingStrategy`, prefix `/api`, port 3001
- `apps/web`: Next.js + next-intl (`apps/web/messages/ar.json`, `en.json`), port 3000
- `packages/types`: shared enums and types
- `.env` lives at the repo root
- Run locally: `pnpm dev:setup` then `pnpm dev`; `pnpm db:reset` starts the database over (see README.md)

## Before every push (in this order, no exceptions)
1. Run `/code-review` on the branch and fix every finding it reports.
2. `npx tsc --noEmit` in `apps/api` and `apps/web`, and eslint on changed files.
   Then `pnpm --filter @halaqat/api test` (Jest unit tests in `apps/api/test/unit`).
3. `bash scripts/e2e/run-all.sh` (needs a `DB_NAME` ending in `_test`) must pass with 0 failed.
4. `pnpm --filter @halaqat/api migration:generate` must say "No changes".
5. A real browser test of every screen the change touches, in Arabic, as each affected role.
Nothing goes to `main` directly. No deploy and no server work until the owner decides to go live.

## Code
- Clean and reusable. Before writing a helper, search for an existing one and reuse it.
  Shared helpers so far: `common/utils/tenant-scope.ts`, `common/utils/writable-fields.ts`,
  `common/utils/query-int.ts` (`?page=`/`?limit=`),
  `sessions/session-access.ts`, `gamification/award-xp.ts`, `gamification/milestone-unlocks.ts`,
  `common/constants/student-titles.ts`, `lib/utils.ts` (web: `localizedText`, `surahTitle`).
- Every new user-facing string goes in both `ar.json` and `en.json`; no hard-coded fallbacks.
- Pick Arabic or English fields with `localizedText(locale, text, textAr)`.

## Multi-tenancy (every mosque fully separated)
- Staff routes get the mosque with `@CurrentMosqueId()` (403 if the account has no mosque).
  Never read `mosqueId` from the body or query.
- Look up by id with `findInMosqueOrFail` / `assertInMosque`: a foreign id is a 404, not a 403.
- TypeORM drops `null`/`undefined` in `where`, which matches every mosque. Never pass a
  possibly-empty mosqueId into `where`.
- Config tables (quest, achievement, milestone_rewards): `mosque_id NULL` = platform default,
  shared and read-only for mosque admins. Event tables: `mosque_id NOT NULL`.
- Recording progress or awarding points goes through `loadStudentForSession` (teacher must own
  the circle, student must be in it).
- Reading a student's records (recitations, points, mushaf, exams) goes through
  `assertCanReadStudent` (lists use `teacherStudentIdsSql`): a teacher only sees students of the
  circles they teach now; admins and supervisors see all. A recitation recorded in a teacher's
  session stays readable to them through `assertCanReadRecitation`; changing it (mushaf
  mistakes) needs the student in their circle now, like recording.
- XP changes go through `awardXp` inside a transaction (row lock, level never goes down,
  milestones unlock, a chosen title is kept).
- Every new endpoint gets a two-mosque check in `scripts/e2e/tenant-flow.sh`.
- Pure helpers (levels, titles, XP, access checks) get a Jest test in `apps/api/test/unit`.
- CI (`.github/workflows/tests.yml`) runs type checks, unit tests, the e2e checks and the
  migration check on every pull request.

## Deleting
- Deletes are soft (`softDelete`/`softRemove`) so students keep their history; see
  `docs/data-deletion.md` for what stays hard and which migrations removed orphan rows.
- Read a relation to a soft-deletable row with `withDeleted: true` when history must show it.

## Migrations
- Change the entity, then `migration:generate`; keep TypeORM's default constraint/index names.
  Give the file and class a descriptive name.
- Hand-write a migration only for data backfills or cleanups.
- Start `up()` with `SET LOCAL lock_timeout = '5s'`; `down()` uses `IF EXISTS`.
- A new DB needs `create extension if not exists "uuid-ossp"` before the first migration.

## Testing data
- Always keep one complete demo mosque (teachers, students, sessions, recitations, rewards,
  leagues) in the seed, and test on it.
- Seed logins: admin@, teacher@, teacher2@, examiner@, supervisor@ `halaqat.test`, password `password123`.
- The seed adds four weeks of history (sessions, attendance, recitations, points, XP, leagues)
  and a second mosque "مسجد الرحمة" (admin2@, teacher3@); see `apps/api/src/seed-demo-history.ts`.
  Re-running `pnpm seed` doesn't duplicate it.

## Commits
- English, conventional style (`fix(api): ...`), body says what changed for users.
