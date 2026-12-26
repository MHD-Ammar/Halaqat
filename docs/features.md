# Features

What each feature does, who uses it, and where the code is. Kept short; the
code and its tests are the detail.

## Roles

- **Admin:** runs a mosque: circles, teachers, students, settings.
- **Teacher:** runs their circles' sessions: attendance, recitation, points.
- **Examiner:** tests students on a juz' in the mushaf.
- **Supervisor:** sees everything in the mosque, changes little.
- **Student:** follows their lessons, level and rewards.
- **Parent:** opens their child's weekly report with a link and a code (no account).
- **Platform owner:** a staff account flagged from the server
  (`pnpm --filter @halaqat/api platform-owner you@example.com`); approves
  mosques that sign up from the web.

Every mosque is fully separate; the rules are in `.claude/CLAUDE.md`.

## Mosque sign-up

A mosque fills in the public form at `/register-mosque` (name, admin's name,
email, phone, password). The request waits; the platform owner sees it under
"طلبات المساجد" (`/platform/mosque-requests`), calls the mosque to confirm,
then approves (the mosque is made with its starter settings and the admin can
log in) or rejects. The form gives the same answer whatever the email, so it
can't reveal who has an account.

Code: `apps/api/src/mosque-requests`, `apps/web/src/app/[locale]/(auth)/register-mosque`,
`apps/web/src/app/[locale]/(dashboard)/platform`.

## Importing a class list

On the students page an admin picks a circle and uploads an Excel (.xlsx) or
CSV file, or pastes rows from Excel. The columns are found by their titles
(name, guardian's name, guardian's phone) or taken in that order. The preview
shows what will be added and which rows were left out; then every student is
added with a username and a one-time password, and the login cards are shown
to print: a QR code that opens the student login with the username filled in,
the password, and the parents' code with a second QR code.

Code: `apps/api/src/students/import-rows.ts` (reading the file, unit-tested),
`students.service.ts` (`previewImport`, `bulkCreate`),
`apps/web/src/components/students/import-students-dialog.tsx`, `login-cards.tsx`.

## Memorization plan

The teacher sets each student's plan: where to start, which way to go
(from Juz' Amma back, or from the start), a target page, new pages a day
(half a page or whole pages), review pages a day, and the study days.
The session screen shows each student's next lesson and due review under their
name; one tap in the student's sheet fills the pages to record. The student
sees the same on their home page.

- Next lesson: the first page of the plan not memorized yet (a new lesson
  recited above "not accepted"); on a half-page plan, each half in turn.
- Due review: the memorized pages seen least recently.
- A change to the plan closes the old version and adds a new one.

Code: `apps/api/src/plans` (`plan-schedule.ts` holds the rules, unit-tested),
`apps/web/src/components/plans`.

## Parents' report

Each student has a parents' link and a 6-digit code (printed on the login card
for imported students; made from the student's page otherwise). The parent
opens the link, types the code once, and the phone remembers it for 180 days.
Five wrong codes in a row lock the link for 15 minutes. The report shows the
week's attendance, new and reviewed pages, the next lesson and review, and the
teacher's note. The teacher can copy the link, send it and the code on WhatsApp
(two messages), replace the link (the old one stops working) or stop it.

Code: `apps/api/src/parent-access` (`parent-access-rules.ts` holds the rules,
unit-tested), `apps/web/src/app/[locale]/parent/[token]`,
`apps/web/src/components/parents`.

## Attendance by scanning cards

An extra way to take attendance, for mosques that gave each student their
login card. On the session screen the teacher opens "حضور بمسح البطاقات" and
walks the circle; the camera reads one card after another (the card's QR code
carries the student's username). On save, the scanned students are present
and the others absent; a late or excused mark set by hand stays.

Code: `apps/web/src/components/attendance`.

## Checks

- Unit tests: `apps/api/test/unit` (`pnpm --filter @halaqat/api test`).
- API checks with two mosques: `scripts/e2e` (`bash scripts/e2e/run-all.sh`).
- Browser check: `apps/web/e2e`, run by GitHub Actions on `qa/**` branches,
  with a screenshot of each screen.
