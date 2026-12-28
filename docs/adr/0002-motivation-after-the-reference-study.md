# ADR 0002: Motivation after the reference study

- Status: accepted (Ammar, 26 Dec 2026, "موافق على الكل")
- Builds on: ADR 0001 (one currency)
- Reference: "حلقات: الملف المرجعي للأفكار وخطة أيام السفر"
  (https://claude.ai/artifact/Vmuv7cm9f9yQbDsCDoN1DF), the binding list of
  what to build and why.

## Context

Most students are 8 to 15 years old. The study found that rewards for opening
an app, rewards that can be bought, and anything left to chance weaken a
child's own wish to memorize, while feedback from the teacher and visible
progress strengthen it. A streak that breaks after one missed day leads to
"it's ruined, I'll stop".

## Decision

1. **One earning source, two views.** XP comes only from what the teacher or
   the examiner witnessed, plus small capped activity points. The student sees
   their **level** (from everything they earned, never goes down) and their
   **store balance** (earned minus spent). No second currency is earned on its
   own. *Done (28 Dec):* `student.earned_xp` holds everything earned and the
   level follows it; `total_xp` is the store balance. A refund goes back to
   the balance only, and leaderboards and XP badges use what was earned.
2. **No daily login bonus.** Opening the app earns nothing. *Done:* the
   endpoint, the student home pop-up and `student.last_login_bonus_at` are gone.
3. **No shields.** Rest days are declared by the teacher for the circle, and
   commitment is weekly, so one missed day breaks nothing. *Done:* shields are
   no longer sold; old shield items were soft-deleted (purchases keep them) and
   `STREAK_SHIELD` stays in the type list only for those old rows. *Done (28 Dec):*
   the daily streak, its shields, its XP multiplier and its reminders are
   gone, with the student columns that held them. The daily challenge code
   (routes, service, Ramadan form) went with it, as ADR 0001 planned; it is
   kept on the branch `archive/daily-challenge`. Its tables (`campaign`,
   `daily_submission`) stay in the database as history, untouched, until the
   mid-January decision on a Ramadan challenge. Old streak badges show only
   to students who earned them, and no new ones can be made.
4. **Nothing left to chance.** No mystery boxes, wheels or random XP. A level
   gift shows what it holds before it is opened.
5. **Mastery comes only from teacher recitations and the exam lab.** What a
   student logs at home gives small activity points and never changes mastery.

## Consequences

- The store sells frames, titles, boosts and real prizes the mosque sets.
- Old shield purchases still show in a student's history.
