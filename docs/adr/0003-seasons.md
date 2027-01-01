# ADR 0003: Seasons

- Status: accepted as part of the reference Doc ("مواسم بقصة وختام", keep with
  changes), approved by Ammar on 26 Dec 2026 and started on his word of
  30 Dec 2026 ("ابدأ بأفكار جديدة").
- Builds on: ADR 0002 (motivation after the reference study)

## Context

A fresh start pulls back a student who fell behind. The reference Doc keeps
seasons with changes: a season is a challenge with dates, the league starts
again, and what a student achieved is kept in an archive. No "boss". Seasons
last 8 weeks, and the first one is Ramadan (expected around 8 Feb 2027).

The app already has seasonal events (an XP multiplier and bonus quests with
start and end times). Seasons are kept apart from them: a season follows the
mosque's Saturday weeks and days, has no multiplier, and resets the league,
while an event is a short boost with times of day. Mixing the two would give
an 8-week XP multiplier by accident.

## Decision

1. **The mosque sets its seasons.** An admin names a season, may write its
   story in a few lines, and picks the Saturday it starts. It lasts exactly
   8 weeks (Saturday to Friday). Seasons never overlap. A season starts after
   today, so no week already under way changes; until it starts it can be
   moved or removed, and once it starts only its name and story change.
2. **The league starts again.** On a season's first week every student starts
   in the first league. Nobody moves down, as before.
3. **Nothing new is earned.** A season adds no points of its own. It counts
   what the student already did in its days, from the record: league points
   (the same daily cap as the weekly league), days attended, pages recited and
   badges earned. A corrected record shows at once.
4. **The ending and the archive.** For a week after a season ends, the
   student's home shows how their season went (the ending). Every season the
   student took part in stays in their achievements as the archive. Nothing
   ranks students across a season: the weekly league stays the only table.

## Consequences

- No stored results and no nightly job: the archive is read from the record,
  which keeps history through soft deletes.
- Staff (admins, supervisors, teachers, examiners) see the list of seasons;
  students see theirs only. Last week's league result says when a new season
  starts everyone again.
