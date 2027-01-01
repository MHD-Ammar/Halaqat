# Reusable web pieces

What already exists in `apps/web/src`, so a new screen uses it instead of a
second copy. Before writing a component, hook or helper, look here and search
the code; if something close exists, extend it. The design rules are in
[DESIGN.md](DESIGN.md).

## Layout and lists (`components/shared`)

| Piece | Use it for |
| --- | --- |
| `DataTable` | A table with columns, a loading state and an empty state (`emptyState={{ icon, title }}`). |
| `EmptyState` | Any list with nothing yet: faint icon, one line, optional second line, optional next step (`children`, such as an add button). |
| `ErrorState` | A list or screen whose data didn't load: one line and a "try again" button (`onRetry={() => refetch()}`, `retrying={isFetching}`). Show it only when `isError && !data`, so a failed background refresh keeps what is on screen, and show no figures (zeros) in its place. |
| `PageError` | The `error.tsx` of the app, the staff part and the student part: a page that breaks while drawing says so, with "try again" and a way home; the menus stay. A wrong address gets `app/[locale]/not-found.tsx`. |
| `Pager` | Previous / next under a paged list (the chevrons turn in Arabic). |
| `SearchInput` | The search box above a list: icon at the start, the app's "search" hint, `size="lg"` for a search page, `busy` while results come. Pair with `useDebouncedValue`. |
| `InitialsAvatar` | A round avatar with a person's initials (`initialsOf` in `lib/utils`). |
| `GenericDialog` | A dialog with a title and content, for a form or a short choice. |
| `StatsCard` (`components/stats-card.tsx`) | One figure with its label and icon, with a loading skeleton. |

## Forms (`components/shared/form-fields.tsx`)

Every form is react-hook-form + zod, and every box is one of these. Each takes
the form's `control`, the field's `name` (checked against the form's values),
a `label`, an optional `hint`, and shows the translated error under it.

| Field | Use it for |
| --- | --- |
| `TextField` | One line (`type` email, password, url, tel, date; `dir="ltr"` for an email). |
| `TextareaField` | Several lines. |
| `NumberField` | A number box: a cleared box is `undefined` (or `null` with `empty={null}`), a non-number `NaN`, so nothing saves as 0 by mistake. Pair with `wholeNumber(0 or 1)` from `lib/number-box` in the schema. |
| `PhoneField` | A phone number (number keypad, left to right, only a number's characters). |
| `SelectField` | A choice from a short list: `options={[{ value, label }]}`. |
| `SwitchField` | An on/off switch in a bordered row. |

For a box none of these fit (a search-and-pick like the circle picker in the
student form), write the `FormField` by hand in that form.

Validation messages are keys (`"required"`, `"minZero"`, `"wholeNumber"`,
`"numberTooBig"`) that `FormMessage` translates; don't put words in a schema.

## Buttons, dialogs and messages

| Piece | Use it for |
| --- | --- |
| `Button busy={mutation.isPending}` | Any button that starts a save: a spinner takes the icon's place and it can't be pressed twice. Don't write your own spinner. |
| `ConfirmationDialog` (`components/ui`) | "Are you sure?" before a delete or anything that can't be undone (`variant="destructive"`, `isPending`, `closeOnConfirm={false}` to close after success). |
| `useErrorToast()` (`hooks/use-error-toast`) | Every failed request: `showError(error, t("saveFailed"))` shows what failed and the server's reason. Don't write `toast({ variant: "destructive", ... })` for an API error. |
| `getApiErrorMessage(error, tErrors)` (`lib/api-error`) | The same text, for showing under a form instead of a toast. |
| `toast` (`hooks/use-toast`) | A success line or a local problem (copy failed). |
| `CelebrationDialog` (`components/gamification`) | Every reward window (level up, badge, league result, gift): emblem, title, confetti, sound, a guard against a second tap. |

## Students, staff and circles

| Piece | Use it for |
| --- | --- |
| `StudentsList view="mosque" \| "teacher"` | The admin's students screen and the teacher's "my students": search, pager, actions (delete for the admin only). |
| `StudentFormDialog` | Adding a student (short form) or changing one (all fields); `circleFixed` for a teacher. |
| `ImportStudentsDialog` | An admin's class list from Excel or pasted rows, then the login cards. |
| `LoginCards` + `loginCardsOf(created)` | The printable cards with each new student's one-time password and QR codes. |
| `UserFormDialog` | Adding or changing a staff account (staff roles only; an admin can't change their own role). |
| `QuestFormDialog` | A quest for the whole mosque (admin, `full`) or one circle (teacher). |
| `CreateCircleDialog` | Adding or changing a circle with its teacher. |

## Attendance and the register

`components/attendance/attendance-status.tsx`: `ATTENDANCE_CYCLE` (the order
a tap moves through), `ATTENDANCE_LOOK` (word key, icon and colour of each
status, in the app's status colours) and `AttendanceBadge`. Any screen that
shows a status uses these. A status read from the API goes through
`attendanceLook(status)` and `isKnownAttendance(status)`: one the server added
before the web knew it reads "غير معروف" and can't be tapped over.

## Grades and results

- `components/recitations/recitation-quality.ts`: `QUALITY_LOOK` (a filled,
  tinted, text and ring look for each of the five recitation grades),
  `qualityLook(value)` for a grade read from the API, and `QUALITY_LABEL_KEY`
  (its word in `StudentAction`). The teacher's sheet, the Mushaf screen and the
  student's recent recitations all use it; a student sees "تُعاد مرة أخرى"
  for a page to repeat, never a verdict.
- `components/exams/exam-result.tsx`: `ResultBadge` and `resultTextClass` for
  an exam passed, not passed this time, or not marked yet.

## Helpers (`lib`)

| Helper | What it does |
| --- | --- |
| `formatDate(locale, date, options?)` (`lib/utils`) | Every date on screen, in the page's language and the Gregorian calendar. A `"2026-12-15"` day stays that day in every time zone. Never call `toLocaleDateString` yourself. |
| `localizedText(locale, text, textAr)` | Picks the Arabic or English field of a record. |
| `surahTitle(name)`, `joinList(items, locale)`, `initialsOf(name)` | A surah's title once, a list joined in the page's language, a name's initials. |
| `pagesText` (`components/plans/plan-format.ts`) | A range of pages in words. |
| `sendOnce(kind, payload, post)` (`lib/form-save`) | A save that must happen once even if the connection drops (attendance, recitations, rewards). |
| `homePathForRole(role)` (`lib/role-home`) | Where each role lands after sign-in. |
| `numberBoxValue`, `numberFromBox`, `wholeNumber` (`lib/number-box`) | Number boxes (already inside `NumberField`). |
| `phoneCharacters`, `PHONE_PATTERN` (`lib/phone`) | Phone boxes (already inside `PhoneField`). |

## Data hooks (`hooks`)

One file per feature, `use-<feature>.ts`, exported from `hooks/index.ts`. A
page never calls `api` itself: add a hook beside the others (same query key
prefix as the feature, so a change refreshes every list of it). Lists that the
server pages (`/users`, `/students`) answer `{ data, meta }`; ask for the
largest page (`STAFF_LIST_LIMIT`) when a screen needs every row.

## Links and language

- Links and page moves use `Link` and `useRouter` from `@/i18n/routing`, so
  the language stays in the address (not `next/link` or `next/navigation`).
- Every word on screen is in both `messages/ar.json` and `messages/en.json`.
- Spacing follows the reading direction: `ms-`/`me-`/`ps-`/`pe-`/`start-`/`end-`,
  never `ml-`/`mr-`/`left-`/`right-` for one side; an arrow that points
  "back" gets `rtl:rotate-180`.
