# Deleting data in Halaqat

What happens to a row and to the history that points at it when something is
deleted. Read this before adding a delete endpoint or a cleanup migration.

## Soft delete is the default

Tables that extend `BaseEntity` (and `milestone_rewards`) have a `deleted_at`
column. Deleting through the API sets it; the row stays, so the students'
history that points at it stays too.

| What the user deletes | How | History that is kept |
| --- | --- | --- |
| Student | `softRemove` | recitations, attendance, points, submissions, purchases |
| Circle | `softRemove` | sessions, attendance, the circle's quests |
| Recitation mistake | `softRemove` (re-derives the page state) | the recitation |
| Quest (admin or teacher) | `softDelete` | `quest_completion` rows, and badges that count them |
| Milestone reward | `softDelete` | `student_milestones` rows (claimed and unclaimed) |
| Achievement (badge) | `softDelete` | `student_achievement` rows |
| Store item | `softDelete` | `store_purchase` rows; pending prizes can still be handed over or cancelled |
| Seasonal event | `softDelete` | the event's quest links |

TypeORM's `find` skips soft-deleted rows, also in `relations`, so a relation
to a deleted row loads as `null`. Where the history must still show it, read
with `withDeleted: true` (store purchase history, pending fulfillments) and
filter out what should stay hidden (for example removed students).
A claim on a deleted milestone answers 404 and is rolled back.

## Hard deletes that stay hard

- **Users** (`users.service.ts`, `remove`): the e-mail has a unique index, so
  a soft-deleted user would block re-adding the same address. Their circles
  and exams keep their rows: the foreign keys are `ON DELETE SET NULL`.
- **Point rules** (custom ones only): transactions keep their own points.
- **Link and per-student rows**: a quest's link to an event, a feed reaction,
  a push subscription. They carry no history.
- **A mosque** has no delete endpoint. Deleting one in the database cascades
  to every row of that mosque.

## Orphan rows that migrations deleted

These migrations removed rows that pointed at nothing or broke a new rule.
The owner confirmed there was no data to keep. They can't be restored.

| Migration | Rows deleted | Why |
| --- | --- | --- |
| `1770492066573-AddMosqueToPointRule` | every `point_rule` | the new `mosque_id NOT NULL` had no value for old rules; mosques get rules again from the defaults |
| `1776153104000-CleanupDuplicateMilestones` | 3 milestones seeded by an earlier migration, and their `student_milestones` | duplicates of the seeded ones |
| `1797107860291-FixStudentMilestoneJoinColumns` | `student_milestones` whose student or milestone no longer existed | the new foreign keys would refuse them |
| `1797107860292-DedupeStudentMilestones` | duplicate `(student_id, milestone_id)` rows, keeping the claimed or oldest one | the new unique index |
| `1797196138531-MakeCampaignsPerMosque` | `daily_submission` rows from another mosque than their campaign, and campaigns left with no mosque | campaigns now belong to one mosque |

## Rules for new code

- A new delete endpoint soft-deletes unless the row carries no history; say
  why in the code if it is a hard delete.
- Scope it to the mosque: `softDelete({ id, mosqueId })` and 404 when
  nothing matched.
- A cleanup migration that deletes rows is hand-written, says in its header
  what it deletes and why, and gets a line in the table above.
