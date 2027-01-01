# API routes

Every route is under `/api` (port 3001 locally). "Who" is the roles that may call it; "signed in" is any signed-in account, "public" needs no sign-in. Every staff route works inside the caller's mosque only (see [ARCHITECTURE.md](ARCHITECTURE.md)). The full request and answer shapes are in Swagger at `/api/docs` when the API runs locally.

Kept up to date by hand: a new route goes here in the same commit.

## analytics

Figures for the admin, supervisor and teacher dashboards; early warning list.

`apps/api/src/analytics/analytics.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/analytics/alerts` | ADMIN, SUPERVISOR |
| GET | `/analytics/overview` | ADMIN, SUPERVISOR |
| GET | `/analytics/my-overview` | ADMIN, TEACHER, EXAMINER |
| GET | `/analytics/teachers` | ADMIN, SUPERVISOR |
| GET | `/analytics/teacher-dashboard` | TEACHER |

## app

Health check.

`apps/api/src/app.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/` | public |

## auth

Sign-in (staff, students), sign-up with a mosque code, profile, password.

`apps/api/src/auth/auth.controller.ts`

| | Route | Who |
| --- | --- | --- |
| POST | `/auth/register` | public |
| POST | `/auth/login` | public |
| POST | `/auth/student/login` | public |
| GET | `/auth/profile` | signed in |
| PATCH | `/auth/profile` | signed in |
| POST | `/auth/change-password` | signed in |

## circle-challenge

A circle's shared goal (pages or days) with its start and end.

`apps/api/src/circle-challenge/circle-challenge.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/circles/:circleId/challenges` | TEACHER, ADMIN, SUPERVISOR |
| POST | `/circles/:circleId/challenges` | TEACHER, ADMIN, SUPERVISOR |
| DELETE | `/circles/:circleId/challenges/:challengeId` | TEACHER, ADMIN, SUPERVISOR |

## circles

Circles, their teacher and students.

`apps/api/src/circles/circles.controller.ts`

| | Route | Who |
| --- | --- | --- |
| POST | `/circles` | ADMIN, TEACHER |
| GET | `/circles` | ADMIN, SUPERVISOR |
| GET | `/circles/my-list` | signed in |
| GET | `/circles/:id` | ADMIN, SUPERVISOR, TEACHER, EXAMINER |
| PATCH | `/circles/:id` | ADMIN |
| DELETE | `/circles/:id` | ADMIN |

## commitment

A circle's rest days (no commitment asked on them).

`apps/api/src/commitment/rest-days.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/circles/:circleId/rest-days` | TEACHER, ADMIN, SUPERVISOR |
| POST | `/circles/:circleId/rest-days` | TEACHER, ADMIN, SUPERVISOR |
| DELETE | `/circles/:circleId/rest-days/:restDayId` | TEACHER, ADMIN, SUPERVISOR |

## curriculum

Surahs and pages of the mushaf (read-only, public).

`apps/api/src/curriculum/curriculum.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/curriculum/surahs` | public |
| GET | `/curriculum/surahs/:number` | public |
| GET | `/curriculum/by-page/:pageNumber` | public |
| GET | `/curriculum/surahs-with-pages` | public |

## exams

The exam lab: create, mark, score, history and hints.

`apps/api/src/exams/exams.controller.ts`

| | Route | Who |
| --- | --- | --- |
| POST | `/exams` | EXAMINER, ADMIN |
| GET | `/exams` | EXAMINER, ADMIN, TEACHER |
| GET | `/exams/search` | EXAMINER, ADMIN |
| GET | `/exams/recent` | EXAMINER, ADMIN |
| GET | `/exams/student/:studentId/hints` | EXAMINER, ADMIN, TEACHER, SUPERVISOR |
| GET | `/exams/student/:studentId/card` | EXAMINER, ADMIN, TEACHER |
| POST | `/exams/:id/submit` | EXAMINER, ADMIN |
| GET | `/exams/:id` | EXAMINER, ADMIN, TEACHER |
| GET | `/exams/student/:studentId` | EXAMINER, ADMIN, TEACHER |

## gamification

Quests, gifts, badges, store items, fulfilment, leagues (admin) and a teacher's circle quests.

`apps/api/src/gamification/admin-gamification.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/gamification/admin/quests` | ADMIN |
| POST | `/gamification/admin/quests` | ADMIN |
| PUT | `/gamification/admin/quests/:id` | ADMIN |
| DELETE | `/gamification/admin/quests/:id` | ADMIN |
| GET | `/gamification/admin/milestones` | ADMIN |
| POST | `/gamification/admin/milestones` | ADMIN |
| PUT | `/gamification/admin/milestones/:id` | ADMIN |
| DELETE | `/gamification/admin/milestones/:id` | ADMIN |
| GET | `/gamification/admin/achievements` | ADMIN |
| POST | `/gamification/admin/achievements` | ADMIN |
| PUT | `/gamification/admin/achievements/:id` | ADMIN |
| DELETE | `/gamification/admin/achievements/:id` | ADMIN |
| POST | `/gamification/admin/leagues/process-weekly-reset` | ADMIN |
| GET | `/gamification/admin/store-items` | ADMIN |
| POST | `/gamification/admin/store-items` | ADMIN |
| PUT | `/gamification/admin/store-items/:id` | ADMIN |
| DELETE | `/gamification/admin/store-items/:id` | ADMIN |
| PUT | `/gamification/admin/store-items/:id/active` | ADMIN |
| GET | `/gamification/admin/events` | ADMIN |
| POST | `/gamification/admin/events` | ADMIN |
| PUT | `/gamification/admin/events/:id` | ADMIN |
| DELETE | `/gamification/admin/events/:id` | ADMIN |
| GET | `/gamification/admin/events/:id/quests` | ADMIN |
| POST | `/gamification/admin/events/:id/quests` | ADMIN |
| DELETE | `/gamification/admin/events/:eventId/quests/:questId` | ADMIN |
| GET | `/gamification/admin/pending-fulfillments` | ADMIN |
| PATCH | `/gamification/admin/fulfillments/:id` | ADMIN |

`apps/api/src/gamification/teacher-quests.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/teacher/quests` | TEACHER |
| POST | `/teacher/quests` | TEACHER |
| PUT | `/teacher/quests/:id` | TEACHER |
| DELETE | `/teacher/quests/:id` | TEACHER |

## memory

The memory map: each page's strength, per student and per circle.

`apps/api/src/memory/memory.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/memory/student/:studentId` | TEACHER, ADMIN, SUPERVISOR |

## mosque-requests

Mosque sign-up and the platform owner's approval.

`apps/api/src/mosque-requests/mosque-requests.controller.ts`

| | Route | Who |
| --- | --- | --- |
| POST | `/mosque-requests` | public |
| GET | `/mosque-requests` | platform owner |
| POST | `/mosque-requests/:id/approve` | platform owner |
| POST | `/mosque-requests/:id/reject` | platform owner |

## mosques

The mosque's own settings (name, time zone, exam rules, recall aim).

`apps/api/src/mosques/mosques.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/mosques/my-mosque` | signed in |
| PATCH | `/mosques/my-mosque` | ADMIN |
| GET | `/mosques/my-mosque/exam-rules` | ADMIN, EXAMINER, TEACHER, SUPERVISOR |
| PUT | `/mosques/my-mosque/exam-rules` | ADMIN |

## mushaf

Word mistakes in the mushaf and where a student stopped.

`apps/api/src/mushaf/mushaf.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/mushaf/state` | STUDENT |
| PATCH | `/mushaf/state` | STUDENT |
| GET | `/mushaf/state/:studentId` | TEACHER, ADMIN, SUPERVISOR |
| PATCH | `/mushaf/state/:studentId` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/mushaf/mistakes/:studentId` | TEACHER, ADMIN, SUPERVISOR, STUDENT |
| GET | `/mushaf/history/:studentId` | TEACHER, ADMIN, SUPERVISOR, STUDENT |
| POST | `/mushaf/mistakes/bulk` | TEACHER, ADMIN, SUPERVISOR |
| DELETE | `/mushaf/mistakes/:id` | TEACHER, ADMIN, SUPERVISOR |

## parent-access

The parents' link and code (staff) and the parents' report (public).

`apps/api/src/parent-access/parent-access.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/parent-access/student/:studentId` | TEACHER, ADMIN, SUPERVISOR |
| POST | `/parent-access/student/:studentId` | TEACHER, ADMIN |
| DELETE | `/parent-access/student/:studentId` | TEACHER, ADMIN |
| PUT | `/parent-access/student/:studentId/note` | TEACHER, ADMIN |
| POST | `/parent/report` | public |

## plans

A student's memorization plan, in versions.

`apps/api/src/plans/plans.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/plans/student/:studentId` | TEACHER, ADMIN, SUPERVISOR |
| PUT | `/plans/student/:studentId` | TEACHER, ADMIN |
| DELETE | `/plans/student/:studentId` | TEACHER, ADMIN |
| GET | `/plans/circle/:circleId` | TEACHER, ADMIN, SUPERVISOR |

## points

Point rules, manual points and their undo, a teacher's weekly reward budget.

`apps/api/src/points/points.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/points/rules` | ADMIN |
| GET | `/points/rules/teacher` | TEACHER, ADMIN |
| POST | `/points/rules` | ADMIN |
| DELETE | `/points/rules/:id` | ADMIN |
| PATCH | `/points/rules/:key` | ADMIN |
| PUT | `/points/rules` | ADMIN |
| POST | `/points/award-by-rule` | TEACHER, ADMIN |
| POST | `/points/manual` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/points/budget` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/points/history/:studentId` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/points/total/:studentId` | TEACHER, ADMIN, SUPERVISOR |

## progress

Recitations (one page or many at once).

`apps/api/src/progress/progress.controller.ts`

| | Route | Who |
| --- | --- | --- |
| POST | `/progress/recitations` | TEACHER, ADMIN, SUPERVISOR |
| POST | `/progress/recitations/bulk` | TEACHER, ADMIN, SUPERVISOR |
| POST | `/progress/recitations/assess` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/progress/recitations/:id` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/progress/students/:studentId/recitations` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/progress/sessions/:sessionId/recitations` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/progress/students/:studentId/total-pages` | TEACHER, ADMIN, SUPERVISOR |

## seasons

8-week seasons (admin); staff read them.

`apps/api/src/seasons/seasons.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/seasons` | ADMIN, SUPERVISOR, TEACHER, EXAMINER |
| POST | `/seasons` | ADMIN |
| PATCH | `/seasons/:id` | ADMIN |
| DELETE | `/seasons/:id` | ADMIN |

## sessions

A circle's day: attendance, a forgotten day, the day's summary.

`apps/api/src/sessions/sessions.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/sessions/today` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/sessions/previous-unsaved` | TEACHER |
| POST | `/sessions/today` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/sessions/history` | TEACHER, ADMIN, SUPERVISOR |
| GET | `/sessions/:id` | TEACHER, ADMIN, SUPERVISOR |
| PATCH | `/sessions/:id/attendance` | TEACHER, ADMIN, SUPERVISOR |
| PATCH | `/sessions/:id/close` | TEACHER, ADMIN, SUPERVISOR |

## student-portal

Everything the student's own app reads and does (home, quests, store, badges, league, feed, reminders).

`apps/api/src/student-portal/leaderboard.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/student-portal/leaderboard/league` | STUDENT |

`apps/api/src/student-portal/student-portal.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/student-portal/quests` | STUDENT |
| POST | `/student-portal/quests/:questId/complete` | STUDENT |
| POST | `/student-portal/quests/:questId/log-progress` | STUDENT |
| GET | `/student-portal/milestones` | STUDENT |
| GET | `/student-portal/achievements` | STUDENT |
| POST | `/student-portal/milestones/:id/claim` | STUDENT |
| GET | `/student-portal/league/last-week-result` | STUDENT |
| POST | `/student-portal/league/last-week-result/seen` | STUDENT |
| GET | `/student-portal/dashboard` | STUDENT |
| GET | `/student-portal/plan` | STUDENT |
| GET | `/student-portal/memory` | STUDENT |
| GET | `/student-portal/week` | STUDENT |
| GET | `/student-portal/home-review` | STUDENT |
| POST | `/student-portal/home-review` | STUDENT |
| GET | `/student-portal/circle-goal` | STUDENT |
| GET | `/student-portal/season` | STUDENT |
| GET | `/student-portal/live-feed` | STUDENT |
| POST | `/student-portal/live-feed/:feedItemKey/react` | STUDENT |
| PATCH | `/student-portal/recitation-reward/:id/seen` | STUDENT |
| GET | `/student-portal/store` | STUDENT |
| POST | `/student-portal/store/:itemId/purchase` | STUDENT |
| GET | `/student-portal/store/purchases` | STUDENT |
| POST | `/student-portal/push/subscribe` | STUDENT |
| DELETE | `/student-portal/push/unsubscribe` | STUDENT |
| GET | `/student-portal/reminder` | STUDENT |
| PUT | `/student-portal/reminder` | STUDENT |

## students

Students: list, add (one or a list), import a class list, login details, profile.

`apps/api/src/students/students.controller.ts`

| | Route | Who |
| --- | --- | --- |
| POST | `/students` | ADMIN, TEACHER |
| POST | `/students/bulk` | ADMIN, TEACHER |
| POST | `/students/import-preview` | ADMIN |
| GET | `/students` | ADMIN, TEACHER, EXAMINER |
| GET | `/students/search` | ADMIN, TEACHER, EXAMINER |
| GET | `/students/unassigned` | ADMIN |
| GET | `/students/by-circle/:circleId` | ADMIN, TEACHER, EXAMINER |
| GET | `/students/:id/profile` | ADMIN, SUPERVISOR, TEACHER, EXAMINER, STUDENT |
| GET | `/students/:id` | ADMIN, TEACHER, EXAMINER |
| PATCH | `/students/:id` | ADMIN, TEACHER |
| DELETE | `/students/:id` | ADMIN |
| POST | `/students/:id/generate-credentials` | ADMIN, TEACHER |

## users

Staff accounts (admin only).

`apps/api/src/users/users.controller.ts`

| | Route | Who |
| --- | --- | --- |
| GET | `/users` | ADMIN, SUPERVISOR |
| POST | `/users` | ADMIN |
| PATCH | `/users/:id` | ADMIN |
| PATCH | `/users/:id/reset-password` | ADMIN |
| DELETE | `/users/:id` | ADMIN |
