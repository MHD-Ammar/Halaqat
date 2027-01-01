# Halaqat design rules

This file is binding. Every new or changed screen follows it. To change a rule,
change this file first (in its own commit, with the reason), then the screens.
The product reference (what to build, and why) is the reference Doc linked in
`.claude/CLAUDE.md`; this file says how it looks and reads.

## 1. Principles

1. **One question per screen.** Each screen answers one question for its role
   and has one main action. If a screen needs explaining, the screen is wrong.
2. **Arabic first.** RTL, Arabic copy, Arabic layout. English is a translation,
   never the other way round.
3. **The teacher's hand is busy.** Teacher screens work with one thumb on a
   phone, during the circle, in three taps or fewer per student.
4. **Calm, not loud.** No countdowns, no "you'll lose it", no fear messages, no
   flashing. Celebrate with the teacher's word and a map turning green.
5. **Respect for the Quran.** No ads, animations, game words ("boss", "loot",
   battle language) or rewards drawn on top of mushaf pages or verses.
6. **Fast on a weak network.** The main screen of each role opens in under two
   seconds on a mid-range phone. Show the shell first, then the data.

## 2. Each role's main screen

| Role | The question it answers | Rules |
| --- | --- | --- |
| Student (8 to 15) | "What do I do today, and how far am I?" | Three cards at most on the home page (today's lesson and review, the student's map, the circle's goal), with one season line under the greeting (not a card) that opens the achievements page; everything else lives one tap away. Big targets, few words, big numbers. |
| Teacher | "Who is next, and what do they recite?" | Attendance, recitation with a grade, next: three taps. The next lesson and the due review are shown before the teacher asks. No required text fields. |
| Examiner | "What do I ask, and where was the mistake?" | The mushaf is the screen. Tapping a word marks the mistake. The score is worked out by the server. |
| Supervisor | "Who is falling behind?" | A short list of alerts with a suggested step each, not a wall of numbers. |
| Parent | "Is my child doing well?" | One page, no account: attendance in words, pages, what's next, the teacher's note. No terms like XP or level. |
| Admin | "Is the mosque set up and running?" | Lists with search, one primary action per list, settings with safe defaults. |

## 3. Colors

Use the tokens, never raw Tailwind colors like `bg-red-500` in new code. The
tokens live in `apps/web/src/app/globals.css` (light and dark) and
`apps/web/tailwind.config.js`.

| Token | Use |
| --- | --- |
| `primary` (emerald) | The main action, links, active states, progress |
| `success` | Done, memorized, present |
| `attention` (calm orange) | Needs a look soon: a page "calling" for review, late, a waiting request |
| `info` (sky) | Review, neutral information |
| `destructive` (red) | Only for deleting and errors. **Never shown to a student about their own progress.** |
| `muted` / `muted-foreground` | Secondary text, empty states, quiet backgrounds |
| `accent` | Soft highlighted backgrounds |

A level gift waiting to be claimed is a waiting request, so it is marked in
`attention` (its icon and frame; its text stays `foreground` so it reads on the
tinted card). A celebration (a new level, a recitation's reward) is in
`primary`. Text in `attention` goes only on a plain card, never on an
`attention` tint.

Weakness is shown in `attention` with a kind word ("يناديك للمراجعة"), never in
red and never as a loss.

A filled `attention` button or chip takes `attention-foreground`, which is a
dark text in both themes, because white on the calm orange is hard to read. A
badge that only needs to be noticed is a tint (`bg-attention/15`, a
`border-attention/50` frame) with the normal text colour.

The five recitation grades have one look (`components/recitations/recitation-quality.ts`):
the two best in `success`, "good" in `info`, and the two that ask for another
try in `attention`. A deduction of points, a teacher with no recent session, a
store item sold out or a setting that needs fixing is never red either: a
deduction is plain text, the others `attention` or `muted`. Red stays on the
button that deletes and on error messages.

Two kinds of colour are not status and keep their own hues: the warm gold of
rewards (the level badge, the store balance, the student sign-in and its
button, a quest's reward) and the tiers of a badge (bronze, silver, gold) or
the colour an admin picks for an event. They never say that something is wrong.

## 4. Type, shape and spacing

- **Font:** Cairo for Arabic (`font-cairo`, set in the locale layout), Uthmanic
  Hafs only for Quran text. Geist for English.
- **Sizes:** body `text-sm` on staff screens and `text-base` on student and
  parent screens; page titles `text-2xl font-bold`; big numbers `text-2xl` to
  `text-3xl font-bold`.
- **Radius:** `--radius` (0.625rem) for inputs and buttons; cards `rounded-lg`
  on staff screens, `rounded-2xl`/`rounded-3xl` on student screens.
- **Touch targets:** the main action of a student, teacher or parent phone
  screen is 44 to 48px tall (`h-11`/`h-12`). Other buttons keep the kit's
  default (`h-9`) until the design pass raises the kit itself; don't go below it.
- **Spacing:** pages `p-4 md:p-6`; stacks `space-y-4`/`space-y-6`; cards
  `p-4`.
- **Icons:** lucide-react, `h-4 w-4` inline, `h-5 w-5` in card titles.

## 5. RTL

- Use logical classes only: `ms-*`/`me-*`, `ps-*`/`pe-*`, `start-*`/`end-*`,
  `text-start`/`text-end`. Not `ml-*`, `mr-*`, `left-*`, `right-*`.
- Arrows and chevrons that mean "back" or "next" get `rtl:rotate-180`.
- Numbers, codes, usernames, emails and phones sit in `dir="ltr"` spans.

## 6. Components

- Build from `apps/web/src/components/ui` (shadcn: Button, Card, Dialog, Sheet,
  Select, Tabs, Input, Textarea, Progress, Skeleton, ConfirmationDialog,
  Toast). Don't add a second component library.
- A destructive or irreversible action always goes through
  `ConfirmationDialog` with the thing's name in the text.
- Lists: a Skeleton while loading, an empty state that says what to do first,
  and an error state with a retry. Never a blank area.
- The gift and store forms stay open while they save, and a save waits for its
  answer with no time limit. Each save carries a save key: if its answer
  doesn't come (no answer, or one that isn't the API's own, such as a
  gateway's), the form says the save isn't confirmed and keeps what was typed,
  and the next save sends that same save again with its key, so the server
  makes it once and answers as it did. An edit another admin changed meanwhile
  isn't sent again; it goes through the usual check. Closing the form with a
  save unconfirmed says to check the list before adding it again, and sends
  nothing. A save that ended on the server without an answer, or one waiting
  longer than the server keeps keys, is never sent again: the form says to
  check the list. Only routes marked @SaveOnce() keep keys, never one whose
  answer holds a secret. Offline, an edit stops at its re-read and a new one
  at its save, and a new save isn't kept to send again (one already waiting
  stays waiting). A delete or switch says it isn't confirmed and reads the
  list. If a connection hangs, reloading the page is the way out. Only the re-
  read just before a save gives up (after 20 s).
- A teacher's recitation, Mushaf assessment and reward go with a save key too:
  pressed again unchanged within twenty minutes after no answer (even after a
  reload, under the same account), the same save goes with the same key and is
  recorded once; once answered, the next press is a new save (the same reward
  given twice on purpose is two rewards). Pressed again past twenty minutes,
  it isn't sent: the screen says to check the student's record first. The
  screen says when a save wasn't confirmed (pressing again unchanged is safe)
  or may have been made (check first); a doubtful undo is checked in the
  points history. A press answered with the earlier save's answer says it was
  already saved (nothing new recorded) and clears the recitation sheet, reward
  entry or Mushaf marks as any save does, since they were that save. The
  student's record is read again after every save, confirmed or not. Offline,
  the press fails at once with a message. While a recitation or Mushaf
  assessment is on its way, its pages wait still (no new marks, types or
  picks) until it's answered; after a save that wasn't confirmed they wait
  still until it's pressed again. Closing the student's sheet lets them go,
  with any Mushaf marks not saved, as closing always has. A reward that wasn't confirmed can be
  pressed again even when the week's budget reads used up.
- The student's daily reminder sits at the foot of today's card as one quiet
  line; its sheet picks a quarter hour and asks the browser for notifications
  only when the student presses to turn it on (ADR 0004).
- Phone sheets (`Sheet side="bottom"`) for per-student actions in the circle;
  dialogs for forms on desktop.
- One feature, one folder: `components/<feature>/` (for example `plans/`,
  `parents/`, `students/`), with hooks in `hooks/use-<feature>.ts`.

## 7. Copy (Arabic and English)

- **Arabic UI copy is simple formal Arabic (فصحى مبسطة)**, short and kind,
  the same register as the rest of the app. Not dialect.
- Say "مسجد" (not "جامع"), "حلقة", "أستاذ", "طالب", "ولي الأمر", "تسميع",
  "حفظ جديد", "مراجعة", "ثبات".
- Buttons start with a verb: "احفظ الخطة", "أرسل الطلب".
- Every string lives in both `messages/ar.json` and `messages/en.json`; no
  hard-coded text and no fallbacks in code. Arabic plurals use ICU `plural`
  with `one`, `two`, `few`, `many`, `other`.
- Errors from the API arrive in Arabic (`common/errors/error-messages.ts`);
  each new API message gets its Arabic line there.

## 8. Motivation (what we show students)

- One earning source (XP from what the teacher witnessed), shown as a level
  that never goes down and a store balance. What the student logs alone (the
  review at home) gives small activity points once a day: they count for the
  level and the store, never for a ranking or for stability (ADR 0002).
- No luck: no mystery boxes, no wheels, no random XP. A level gift says what
  it holds (extra XP, a title or a frame) before the student claims it, and
  it is called a gift, never a box.
- Cooperation first: the circle's goal before individual rankings. The weekly
  circle league is the only ranking: it shows the first three and the
  student's own place, never the bottom places. It runs on the commitment's
  week (Saturday to Friday) and its points come from recitations the teacher
  heard, at most 100 a session day; more session days, then reciting first,
  settle a tie. Up to half of those with points move up, from the podium;
  nobody moves down.
- No streak that breaks: a weekly commitment that starts fresh each Saturday,
  with rest days the teacher declares.
- No reward for just opening the app.

## 9. Notifications

- Student: at most one a day. Parent: one a week, plus exam results. Teacher:
  the session reminder.
- None between 9 pm and 7 am in the mosque's time zone.

## 10. Checking a screen

Before a screen counts as done:

- [ ] It answers its role's question on a 390x844 phone without scrolling for
      the main action.
- [ ] Arabic, RTL, with no English text showing.
- [ ] Loading, empty and error states are there.
- [ ] Tokens only; no red shown to a student about their progress.
- [ ] A browser check covers it, with a screenshot (`apps/web/e2e`).
