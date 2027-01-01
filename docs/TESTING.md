# Test plan

Every role and its flows, what checks each one today, and what is still
missing. Three kinds of check:

- **Unit**: Jest tests of pure rules, `apps/api/test/unit` (`pnpm --filter @halaqat/api test`).
- **API**: the curl checks with two mosques, `scripts/e2e` (`bash scripts/e2e/run-all.sh`): `api-flow.sh` and `tenant-flow.sh`.
- **Browser**: Playwright with screenshots, `apps/web/e2e`, run on every push to a `qa/**` branch (`browser-check.yml`).

A flow counts as covered when the rule is checked in the API and the screen
is opened by the role that uses it in the browser. "Gap" marks what is
missing; gaps are filled in the order of the list at the end.

## Platform owner

| Flow | Unit | API | Browser |
| --- | --- | --- | --- |
| Approve or reject a mosque that signed up | | ✓ | ✓ approve |
| A new mosque starts with ready defaults | ✓ | ✓ | |

## Admin

| Flow | Unit | API | Browser |
| --- | --- | --- | --- |
| Sign in, land on the overview | | ✓ | Gap |
| Add, change and remove a staff account; roles limited to staff; can't change own role or remove own account | | ✓ | Gap |
| Add a circle with its teacher, change it, remove it | | ✓ | Gap |
| Add one student, change, remove, login details | ✓ credentials | ✓ | Gap |
| Import a class list (Excel or pasted) and print login cards | ✓ rows | ✓ | ✓ |
| Memorization plan: see, change (versions) | ✓ schedule | ✓ | ✓ |
| Parents' link and code | ✓ | ✓ | ✓ (teacher) |
| Settings: mosque, point rules, custom rules | | ✓ | ✓ exam rules, recall aim |
| Rewards: quests, gifts (milestones), badges, store items, events | ✓ reward rules | ✓ | ✓ gift, store item |
| Seasons | ✓ | ✓ | ✓ |
| Fulfil or cancel a store purchase (real-world items) | | ✓ | Gap |
| Reset a staff password | | ✓ (other mosque refused) | Gap |

## Supervisor

| Flow | Unit | API | Browser |
| --- | --- | --- | --- |
| Early warning list | | ✓ | ✓ |
| Read any student and plan, no edit | | ✓ | ✓ plan |
| Overview and teacher figures | | ✓ | Gap |

## Teacher

| Flow | Unit | API | Browser |
| --- | --- | --- | --- |
| Sign up with the mosque's code, first-run setup (circle, students, login cards) | | ✓ sign-up | Gap |
| Start the day, attendance by tap, "did everyone else come?" | ✓ | ✓ | ✓ |
| Attendance by scanning cards | ✓ | | ✓ |
| A forgotten day | ✓ | ✓ | ✓ |
| Record a recitation (next lesson in one tap), its points and XP | ✓ | ✓ | ✓ |
| Reward or undo points within the weekly budget | ✓ budget | ✓ | Gap |
| Rest days for the circle | ✓ | ✓ | ✓ |
| Circle challenge | ✓ | ✓ | ✓ |
| Circle quests | | ✓ | Gap |
| My students: add, change, login details (no delete) | | ✓ | Gap |
| The day's summary | | ✓ | Gap |
| Opens the circle on a weak connection | | | ✓ |
| Reads in English | | | ✓ |

## Examiner

| Flow | Unit | API | Browser |
| --- | --- | --- | --- |
| Exam lab: weakest pages, mark words, server scores | ✓ exam rules | ✓ | ✓ |
| A student's exam card and juz history | | ✓ | Gap (history) |

## Student

| Flow | Unit | API | Browser |
| --- | --- | --- | --- |
| Sign in (username or QR link) | | ✓ | ✓ |
| Home: next lesson, review, week, 3 cards at most | ✓ | ✓ | ✓ |
| Review at home | ✓ | ✓ | ✓ |
| Quests: finish a quest, log progress | ✓ | ✓ | Gap |
| Store: buy, balance goes down, level stays | ✓ XP | ✓ | Gap |
| Badges, gifts, level up windows | ✓ | ✓ | ✓ (windows closed on the way) |
| Weekly league and last week's result | ✓ | ✓ | ✓ |
| Season and archive | ✓ | ✓ | ✓ |
| Gentle reminder: pick a time | ✓ | ✓ | ✓ |
| Memory map | ✓ | ✓ | ✓ |
| Add the app to the home screen | | | ✓ |

## Parent

| Flow | Unit | API | Browser |
| --- | --- | --- | --- |
| Open the weekly report with the link and code; the phone remembers it | ✓ | ✓ | ✓ |
| A replaced link stops working | | ✓ | |

## Everyone

| Flow | Unit | API | Browser |
| --- | --- | --- | --- |
| Every mosque kept apart (a foreign id is 404) | ✓ | ✓ | |
| Errors in one shape with an Arabic message | ✓ | ✓ | |
| Profile: name, phone, password | | ✓ | Gap |
| Login limit, security headers, CORS | ✓ | ✓ | |

## Gaps, in the order they get filled

1. Teacher first-run setup: sign up with the mosque's code, make the circle, add students, see the login cards.
2. Admin: add a circle with its teacher (the teacher list was empty before Jan 1), add a staff account, and see there's no delete on the admin's own row.
3. Student: finish a quest and buy a store item (balance down, level unchanged).
4. Teacher: reward and undo points; circle quests; my students.
5. Admin: fulfil a store purchase; reset a staff password.
6. Profile: change the name and the password.
7. Supervisor and admin overview figures; examiner juz history; the day's summary.
