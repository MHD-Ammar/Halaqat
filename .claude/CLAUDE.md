# Halaqat: rules for Claude

Quran circle (halaqa) management for mosques: teachers record attendance and
recitation, students follow their memorization, parents follow their child.
pnpm + Turbo monorepo. Read this file first; it saves a scan of the code.

## Binding references
- Product reference (what to build and why, decisions, the travel-days plan):
  https://claude.ai/artifact/Vmuv7cm9f9yQbDsCDoN1DF. Build only what it
  approves; a new idea gets a written decision first.
- Design rules: `docs/DESIGN.md`. Every screen follows it.
- Decisions on record: `docs/adr/`. Deletion rules: `docs/data-deletion.md`.
- How it fits together: `docs/ARCHITECTURE.md`. Reusable web pieces: `docs/COMPONENTS.md`
  (read it before writing a component, hook or helper). Routes: `docs/API.md`
  (a new route goes there). Test plan: `docs/TESTING.md`.
- UX comes first: the easiest flow for the teacher, student and parent wins.

## Map
- `apps/api`: NestJS + TypeORM + Postgres, `SnakeNamingStrategy`, prefix `/api`, port 3001.
  One folder per domain in `src/`: `auth`, `users`, `mosques`, `mosque-requests`
  (sign-up + platform owner), `circles`, `students` (incl. class import),
  `sessions` (attendance, `session-access.ts`), `progress` (recitations),
  `mushaf` (word mistakes), `plans` (memorization plan), `parent-access`
  (parents' link and report), `exams`, `points`, `gamification`, `quests`,
  `student-portal`, `commitment` (weekly commitment, comebacks, rest days),
  `notifications`, `analytics`, `curriculum`.
  Pure rules sit next to their module (`*-rules.ts`, `plan-schedule.ts`,
  `import-rows.ts`) and have unit tests in `apps/api/test/unit`.
- `apps/web`: Next.js 15 + next-intl (`messages/ar.json`, `en.json`), port 3000.
  Pages in `src/app/[locale]/` (`(dashboard)` staff, `(student-portal)`,
  `(auth)`, `parent/[token]` public). Components per feature in
  `src/components/<feature>/`, data hooks in `src/hooks/use-<feature>.ts`,
  UI kit in `src/components/ui`. `api` (signed in) and `publicApi` (no token)
  in `src/lib/api.ts`.
- `packages/types`: shared enums and types; rebuild after changes
  (`pnpm --filter @halaqat/types build`).
- `scripts/e2e`: API checks (`run-all.sh` = fresh DB, migrations, seed, API,
  `api-flow.sh` + `tenant-flow.sh`). `apps/web/e2e`: browser checks (Playwright).
- `.env` lives at the repo root (`.env.example` documents every variable).

## Commands
- Run locally: `pnpm dev:setup` then `pnpm dev`; `pnpm db:reset` starts the database over.
- API: `pnpm --filter @halaqat/api test` (unit), `seed`, `migration:run`,
  `mosque:create "name"`, `platform-owner you@example.com`.
- E2E: `bash scripts/e2e/run-all.sh` (needs a `DB_NAME` ending in `_test`).
- Browser check: GitHub Actions `browser-check.yml` on pushes to `qa/**`
  branches. Screenshots: the `qa-shots` branch, folder named after the qa/
  branch (`git fetch origin qa-shots`), also the run's artifact for 3 days; locally
  `pnpm --filter @halaqat/web test:browser` with the API and web running on a
  `_test` database seeded fresh (the tests change demo data).
- Seed logins: admin@ (also platform owner), teacher@, teacher2@, examiner@,
  supervisor@ `halaqat.test`, password `password123`. Second mosque
  "مسجد الرحمة": admin2@, teacher3@. Demo parents' links open with `123456`.

## Before every push (in this order, no exceptions)
1. A deep `/code-review` (high) on the branch range; fix every finding.
2. `npx tsc --noEmit` in `apps/api` and `apps/web`, eslint on changed files,
   `pnpm --filter @halaqat/api test`.
3. `bash scripts/e2e/run-all.sh` passes with 0 failed.
4. `pnpm --filter @halaqat/api migration:generate` says "No changes".
5. A browser check of every screen the change touches, in Arabic, as each
   affected role: push to a temporary `qa/<name>` branch, read the run, fix
   what fails. Ammar still tries it on his laptop before anything is merged.
Nothing goes to `main` directly and no pull request without Ammar's word.
No deploy and no server work until the owner decides to go live.

## Branches and commits
- Feature branches `feat/<name>`, stacked on the previous one when work
  depends on it; never a branch name with "claude". `qa/<name>` only for the
  browser check.
- Author: `MHD-Ammar <62371028+MHD-Ammar@users.noreply.github.com>`; no
  Co-Authored-By line.
- Commit message: English, short, with details as a list:
  ```
  feat: parents follow their child with a secret link
   - what changed for users
   - another detail worth knowing
  ```
  Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`.

## Code
- Clean and reusable, no tech debt: don't build something to throw away.
  Before writing a helper, search for an existing one and reuse it.
  Shared helpers: `common/utils/tenant-scope.ts`, `common/utils/writable-fields.ts`,
  `common/utils/query-int.ts` (`?page=`/`?limit=`), `common/utils/unique-violation.ts`,
  `common/utils/email.ts`, `sessions/session-access.ts`, `gamification/award-xp.ts`,
  `gamification/milestone-unlocks.ts`, `common/utils/mosque-day.ts`
  (`dayInTimeZone`, `mosqueTimeZone`), `common/constants/student-titles.ts`;
  web: `lib/utils.ts` (`localizedText`, `formatDate`, `surahTitle`, `joinList`, `initialsOf`),
  `components/plans/plan-format.ts` (`pagesText`), `components/shared/form-fields.tsx`,
  `components/shared/empty-state.tsx`, `Button busy`, `hooks/use-error-toast.ts`; the full list
  is in `docs/COMPONENTS.md`.
- API shared helpers also: `common/utils/paginated.ts` (`paginated`, `PaginatedResult`),
  `auth/interfaces/auth-user.interface.ts` (`AuthUser`).
- Every new user-facing string goes in both `ar.json` and `en.json` (formal
  simple Arabic, see `docs/DESIGN.md`); no hard-coded fallbacks. Each new API
  error message gets its Arabic line in `common/errors/error-messages.ts`.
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
- Reading a student's records goes through `assertCanReadStudent` (lists use
  `teacherStudentIdsSql`): a teacher only sees students of the circles they teach now; admins
  and supervisors see all. Changing a student's things (plan, parents' link) uses
  `assertCanReadStudent(..., { forWrite: true })`. A recitation recorded in a teacher's
  session stays readable to them through `assertCanReadRecitation`.
- XP changes go through `awardXp` inside a transaction (row lock, level never goes down,
  milestones unlock, a chosen title is kept). It raises the store balance (`total_xp`) and
  everything earned (`earned_xp`, which the level follows); a store refund goes back to the
  balance only, through `refundToBalance`.
- Every new endpoint gets a two-mosque check in `scripts/e2e/tenant-flow.sh`.
- Pure helpers (levels, titles, XP, access checks, schedules) get a Jest test in `apps/api/test/unit`.
- CI (`.github/workflows/tests.yml`) runs type checks, unit tests, the e2e checks and the
  migration check on every pull request.

## Deleting and history
- Deletes are soft (`softDelete`/`softRemove`) so students keep their history; see
  `docs/data-deletion.md`. Read a relation to a soft-deletable row with `withDeleted: true`
  when history must show it.
- Plans are kept in versions (a change closes the old row); parents' links are replaced the same way.

## Migrations
- Change the entity, then `migration:generate`; keep TypeORM's default constraint/index names.
  Give the file and class a descriptive name.
- Hand-write a migration only for data backfills or cleanups.
- Start `up()` with `SET LOCAL lock_timeout = '5s'`; `down()` uses `IF EXISTS`.
- A new DB needs `create extension if not exists "uuid-ossp"` before the first migration.

## Testing data
- Always keep one complete demo mosque (teachers, students, sessions, recitations, rewards,
  leagues, plans, parents' links) in the seed, and test on it.
- The seed adds four weeks of history and a second mosque; see
  `apps/api/src/seed-demo-history.ts`. Re-running `pnpm seed` doesn't duplicate it.
