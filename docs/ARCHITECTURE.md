# How Halaqat is built

One page on how the parts fit, for whoever changes the code next. The rules
you must keep are in `.claude/CLAUDE.md`; what each feature does is in
[features.md](features.md); the reusable web pieces are in
[COMPONENTS.md](COMPONENTS.md); every API route is in [API.md](API.md).

## The three packages

| Package | What it is | Where to start |
| --- | --- | --- |
| `apps/api` | NestJS + TypeORM + Postgres, every route under `/api` | `src/app.module.ts`, one folder per domain |
| `apps/web` | Next.js 15 (App Router) + next-intl, Arabic first | `src/app/[locale]/`, `src/components/`, `src/hooks/` |
| `packages/types` | Enums, limits and messages both sides share | `src/index.ts`; rebuild after a change (`pnpm --filter @halaqat/types build`) |

A limit or a message the server checks and the web shows (a name's length, a
reward's largest XP, a role list) lives once in `packages/types`, and both
sides import it. Don't copy a number into the other side.

## A request from the screen to the database

1. **Screen**: a page in `apps/web/src/app/[locale]/...` uses a hook from
   `src/hooks/use-<feature>.ts`. Pages don't call the API themselves.
2. **Hook**: react-query (`useQuery` to read, `useMutation` to change) calls
   `api` (signed in) or `publicApi` (the parents' report, sign-up) from
   `src/lib/api.ts`. The client adds the token and, when the server answers
   with an error, puts the Arabic message in `message` and keeps the English
   one in `messageEn` (so code can still match the English text).
3. **Route**: a controller in `apps/api/src/<domain>/<domain>.controller.ts`
   checks the caller with `JwtAuthGuard` + `RolesGuard` + `@Roles(...)`, takes
   the mosque with `@CurrentMosqueId()` (never from the body or query) and
   validates the body with a DTO (class-validator; unknown fields are
   refused).
4. **Service**: the domain's service does the work inside the caller's mosque.
   Pure rules (no database) sit beside it in `*-rules.ts` files with Jest
   tests in `apps/api/test/unit`.
5. **Errors**: every error leaves through `common/filters/http-exception.filter.ts`
   with a code (`common/errors/error-codes.ts`) and, where one exists, its
   Arabic line (`common/errors/error-messages.ts`). On the web,
   `useErrorToast()` shows it in a red message, or `getApiErrorMessage()`
   gives the text for a form.

## Every mosque kept apart (tenancy)

- Staff and students carry their `mosqueId` in the signed-in user; every
  query filters by it. `common/utils/tenant-scope.ts` has
  `findInMosqueOrFail` / `assertInMosque`: an id from another mosque answers
  404, never 403, so it can't reveal what exists elsewhere.
- TypeORM drops `undefined` in `where`, which would match every mosque: a
  possibly empty `mosqueId` never goes into `where`.
- Who may read a student: `sessions/session-access.ts`
  (`assertCanReadStudent`, `teacherStudentIdsSql` for lists). A teacher sees
  the students of the circles they teach now; admins and supervisors see the
  whole mosque. A recitation a teacher recorded stays readable to them
  (`assertCanReadRecitation`).
- Config tables (quests, badges, gifts) keep `mosque_id NULL` for the
  platform's defaults, shared and read-only for a mosque's admin.
- Every new route gets a two-mosque check in `scripts/e2e/tenant-flow.sh`.

## Sign-in

- **Staff**: email + password → JWT (`auth`). The platform owner is a staff
  account flagged from the server (`platform-owner.ts`).
- **Students**: a username + password made for them (`students`), shown once
  on the login cards; the same JWT, role `STUDENT`.
- **Parents**: no account. A secret link plus a 6-digit code opens a child's
  report (`parent-access`); a new link replaces the old one.
- New mosques sign up on the web and wait for the platform owner's approval
  (`mosque-requests`).

## Points, levels and the store (one earning source)

Decided in `docs/adr/0001` and `0002`. A student earns XP (recitations, quests,
a teacher's reward, gifts). XP raises two numbers together:

- `earned_xp`: everything ever earned. The level follows it and never goes down.
- `total_xp`: the store balance. Buying spends it; a refund goes back here only
  (`refundToBalance`).

Every change goes through `gamification/award-xp.ts` inside a transaction (row
lock, milestones unlock, a chosen title is kept). Leagues rank the week's
XP only (`league.service.ts`, weekly job in `league.scheduler.ts`); seasons
group 8 weeks (`seasons`, ADR 0003).

## Memorization and the memory map

- The plan (`plans`) says what comes next; it is kept in versions (a change
  closes the old row).
- `memory` keeps one row per memorized page (`page_memory`) with an FSRS
  strength (ts-fsrs). Teacher recitations and the exam lab feed it; the due
  review picks the weakest plan pages. `pnpm --filter @halaqat/api memory:rebuild` rebuilds it from
  the record and gives the same rows.
- The exam lab (`exams`) scores on the server with the mosque's rules
  (`exam-rules.ts`) and marks words in the mushaf (`mushaf`).

## The week and motivation

`commitment` holds the weekly commitment (days kept, comebacks) and the
teacher's rest days; dates are the mosque's own day
(`common/utils/mosque-day.ts`: `mosqueTimeZone`, `dayInTimeZone`). The daily
streak is gone (ADR 0002). `reminders` sends one gentle push a day, only if
nothing was done (ADR 0004).

## Saving safely on a weak connection

- A save the teacher might press twice (attendance, a recitation, a reward)
  carries a save key: `common/save-once` on the server answers the second
  send with the first result; `sendOnce` in `apps/web/src/lib/form-save.ts`
  sends it and resends it after a dropped connection.
- The web app is a PWA (`public/sw.js`, `src/lib/pwa.ts`): screens and files
  are kept per build, Mushaf pages in the browser cache (ADR 0005). It needs
  HTTPS in production.

## Deleting

Deletes are soft so students keep their history; the exceptions and why are in
[data-deletion.md](data-deletion.md).

## Adding a route

1. DTO in `<domain>/dto` (class-validator, limits from `packages/types` where the web shows them too).
2. Controller method with `JwtAuthGuard`, `RolesGuard`, `@Roles(...)`, `@CurrentMosqueId()`.
3. Service method: look up by id with `findInMosqueOrFail`; reading a student's things through `assertCanReadStudent`; XP through `awardXp`.
4. Each new English error message gets its Arabic line in `common/errors/error-messages.ts`.
5. A pure rule goes in a `*-rules.ts` file with a Jest test; the route gets a two-mosque check in `scripts/e2e/tenant-flow.sh`.
6. The route goes in [API.md](API.md).

## Adding a screen

1. Page in `apps/web/src/app/[locale]/(dashboard|student-portal)/...`; words in both `messages/ar.json` and `messages/en.json` (formal simple Arabic, [DESIGN.md](DESIGN.md)).
2. Data through a hook in `src/hooks/use-<feature>.ts`, never `api` in the page.
3. Build it from the pieces in [COMPONENTS.md](COMPONENTS.md): form fields, `EmptyState`, `Button busy`, `useErrorToast`, `formatDate`.
4. A browser check in `apps/web/e2e` for the role that uses it, with a screenshot.

## Tests

- Jest unit tests for pure rules: `apps/api/test/unit`.
- API checks with two mosques: `scripts/e2e` (`run-all.sh` starts a fresh
  database, the migrations, the seed and the API).
- Browser checks with screenshots: `apps/web/e2e` (Playwright), run by
  `browser-check.yml` on `qa/**` branches.
- What covers each role and flow: [TESTING.md](TESTING.md).
