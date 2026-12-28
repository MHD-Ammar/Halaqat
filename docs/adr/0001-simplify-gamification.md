# ADR 0001: Simplify gamification for the first full version

- Status: accepted (Ammar, 20 Dec 2026; refined 24 Dec 2026)
- Context doc: "حلقات: دراسة المنتج وخطة الشهر القادم" (the product study and 4-week plan)

## Context

Gamification grew faster than the core of the app. Today it has 17 tables
against 12 core ones, and a student meets about 18 separate ideas:

- Two currencies. **XP** (`student.total_xp`) is earned from recitations,
  quests, the login bonus and the daily challenge, and is spent in the store
  (spending never lowers the level). **Points** (`student.total_points`, logged
  in `point_transaction`) come from the teacher's point rules and manual points.
- Four "do something, get XP" systems: quests, the daily challenge, campaigns
  (the daily challenge's forms) and seasonal events.
- Four recognition systems: achievements, milestones, badges and titles.
- Three leaderboards.

The study found that this weight makes the student home crowded (about 15
widgets) and hides what matters to a mosque: attendance, recitation and the
memorization plan.

## Decision

1. **One currency the student sees.** Teacher points become XP: every point
   award also goes through `awardXp` with the same amount, inside the same
   transaction, and `point_transaction` stays as the log of why. The student
   sees one number and one level. The store keeps spending XP. `total_points`
   stays in the database during the move and is dropped by a later migration
   once nothing reads it.
2. **One task system: "challenges".** Quests, campaigns and seasonal events
   become one model with a schedule (daily, weekly, dated) and a target. The
   first version ships with quests only.
3. **One recognition system: "badges".** Achievements, milestones and badges
   become one model with a rule and a reward. Level titles stay as they are,
   since they come from the level and are not earned separately.
4. **One leaderboard**: the weekly circle league. The others are removed from
   the student's screens.
5. **The daily challenge is out of the first version** (decision 1 of the study).
   - 24 Dec 2026: its staff screens (`/ramadan`, its leaderboard, the two
     challenge dashboards and the campaign admin) are removed from the web app.
     The full code before the removal is kept on the branch `archive/daily-challenge`.
   - The API module stays for now because the streak, its shields and the
     streak XP multiplier read daily submissions. Until the next step nothing
     records new submissions from the app, so streaks fall to 0 and shields are not used up
     (they are only spent when a new day is recorded).
   - The student's screens no longer show the streak, its calendar, shields,
     multiplier or the "today's challenge" card and countdown, since nothing
     moves them. Shield store items are switched off (a data migration), the
     student store hides them and new mosques get none; shields already bought
     are kept for when the streak returns. While it is paused
     (`STREAK_BONUS_PAUSED` in common/constants/streak-multiplier.ts) the
     streak gives no XP bonus, and shields are not sold, earned or used up;
     a student keeps the shields they had.
   - Students can't record the daily challenge themselves: the student routes
     (`/student-portal/quests/today` and `/quests/submit`) are removed; it was
     staff-only before launch anyway.
   - New mosques no longer get a starter campaign, and the two daily push
     reminders ("today's wird" at 16:00 and "streak at risk" at 18:00) send
     nothing while `STREAK_BONUS_PAUSED` is on, since nothing can record the
     day they remind about; they start again when it is turned off.
   - Next step: derive the streak from attendance and recitations (a day counts
     when the student attended a session or recited), move the shields onto it,
     then remove the daily-challenge module, its routes and its tables with a
     migration.
   - 28 Dec 2026: done another way. ADR 0002 replaced the streak with a weekly
     commitment, so the streak, its shields and the daily-challenge module
     were removed; the tables stay as history (see ADR 0002, point 3).
   - Mid-January: decide whether a simple Ramadan template comes back as a
     "challenge" under point 2. Ramadan 1448 is expected around 8 Feb 2027.

## Consequences

- Each step is its own branch and goes through the usual checks (code review,
  unit and e2e tests, migration check, browser test in Arabic per role).
- Steps 1 to 4 change data, so each one gets a backfill migration and e2e
  checks that totals before and after the move match.
- History is never lost: logs (`point_transaction`, submissions, purchases)
  stay readable even when the feature that wrote them is gone.
