# ADR 0004: Gentle reminders

- Status: accepted as part of the reference Doc (part 4, "لا تفوّت مرتين" and
  "تذكير يومي واحد بوقت بيختاره الطالب"; the notification budget in the PWA
  part), approved by Ammar on 26 Dec 2026 and started on his word of
  30 Dec 2026 ("ابدأ بأفكار جديدة").
- Builds on: ADR 0002 (no streak, weekly commitment, rest days)

## Context

A streak that breaks makes a child stop; one gentle word after a single miss
brings them back ("don't miss twice"). A reminder at a time the student picks
helps the daily wird without nagging. The app already keeps push
subscriptions and a service worker, but sends nothing since the streak
reminders went.

## Decision

1. **One daily reminder at a time the student picks**, every quarter hour from
   07:00 to 20:45 in the mosque's time zone. It is off until the student turns
   it on. It comes only on a day with nothing done yet (no session attended,
   no review at home) and never on the circle's rest day.
2. **Don't miss twice.** When the student's last session before today was an
   absence (not excused) and no reminder came since, the day's reminder says
   gently that the circle waits for them, once per absence, within a week of it.
3. **At most one push a day**, within half an hour after the picked time (a
   time saved later in the day waits for tomorrow), and none between 21:00
   and 07:00. Turning the reminder off stops every push.
4. Pushes go only to a student who turned notifications on in the app; an
   iPhone needs the app added to the home screen first. A phone gets the
   pushes of the student who turned them on there last, and signing out drops
   them. The server posts only to the browsers' own push services.
5. Parents get no push yet (their report is a link); that waits for the phone
   account.

## Consequences

- `student.reminder_time` holds the picked time, `student.reminder_set_at` when
  it was saved, and `student.reminded_on` the last day a reminder went, which
  also keeps a second one away that day.
- "Came today" and "the last session was an absence" read attendance as the
  commitment does: a register the teacher hasn't saved says nothing, a
  recitation shows the student came, and rest days and excused are no absence.
- A server without VAPID keys sends nothing and says so once in its log.
- The push words live in the API in both languages, since the server sends
  them; each phone gets the app language it turned notifications on in.
- The reminder shows as on only while a phone of the student can get it, and
  a device without its own subscription says the reminder is on elsewhere.
- A sign-in that expires without signing out keeps the phone's subscription
  until another student turns reminders on there; signing out is what drops it.
  Signing out or turning off on a shared phone lets the browser go only when
  the phone was the signed-in student's, so another student's reminder stays.
- Each phone keeps the server key it subscribed with. When the server's keys
  change, phones made with the earlier key are switched off at start, since the
  push service refuses them; the student turns the reminder on again (going
  back to the earlier keys doesn't switch them on, since a phone's own "gone"
  answer looks the same in the table).
