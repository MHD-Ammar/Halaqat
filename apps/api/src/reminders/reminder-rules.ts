/**
 * Reminder rules (ADR 0004): one a day at most, at the student's time, never
 * at night, only on a day with nothing done yet and never on a rest day. After
 * an absence, the day's reminder says the circle waits for them, once.
 */

import { minutesOf, REMINDER } from "@halaqat/types";

import { daysBetween } from "../common/utils/mosque-day";

export type ReminderKind = "comeBack" | "daily";

export interface ReminderState {
  /** The mosque's clock now ("HH:MM") */
  now: string;
  /** The mosque's date today */
  today: string;
  /** The student's picked time, or null when reminders are off */
  reminderTime: string | null;
  /** The last day a reminder went, or null */
  remindedOn: string | null;
  /** When the time was last saved, on the mosque's clock ("YYYY-MM-DD HH:MM"), or null */
  setAt: string | null;
  /** Came to a session today (the teacher saved it, or the student recited), or reviewed at home today */
  doneToday: boolean;
  /** Today is the circle's rest day */
  restToday: boolean;
  /** The date of the student's last settled session before today when it was an absence, else null */
  lastAbsence: string | null;
}

/** Whether a reminder at this time is still on time now: within the half hour after it, before night */
export function stillOnTime(reminderTime: string, now: string): boolean {
  const sinceTime = minutesOf(now) - minutesOf(reminderTime);
  return sinceTime >= 0 && sinceTime < REMINDER.windowMinutes && now >= REMINDER.earliest && now < REMINDER.quietFrom;
}

/** Which reminder goes to the student now, or null */
export function reminderFor(state: ReminderState): ReminderKind | null {
  if (state.reminderTime === null) return null;
  // Within a short while after the picked time: a time saved later in the day waits for tomorrow
  if (!stillOnTime(state.reminderTime, state.now)) return null;
  if (state.remindedOn === state.today) return null;
  // A time saved today after it had passed waits for tomorrow
  if (state.setAt !== null && state.setAt.slice(0, 10) === state.today && state.setAt.slice(11) >= state.reminderTime) return null;
  if (state.doneToday || state.restToday) return null;
  // A recent absence with no reminder since (the day of it counts as before)
  const comeBackDue =
    state.lastAbsence !== null &&
    daysBetween(state.lastAbsence, state.today) <= REMINDER.comeBackWithinDays &&
    (state.remindedOn === null || state.remindedOn <= state.lastAbsence);
  return comeBackDue ? "comeBack" : "daily";
}

/**
 * What each reminder says, in both languages: the server sends it, so it lives
 * here, and each phone gets the language it turned notifications on in
 */
export const REMINDER_TEXT: Record<ReminderKind, { title: string; body: string; titleEn: string; bodyEn: string }> = {
  daily: {
    title: "وردك اليوم",
    body: "دقائق قليلة مع القرآن تكفي. افتح وردك وراجع ما تيسّر.",
    titleEn: "Your wird today",
    bodyEn: "A few minutes with the Quran is enough. Open your wird and review what you can.",
  },
  comeBack: {
    title: "حلقتك تنتظرك",
    body: "اشتقنا لك في الحلقة. الجلسة القادمة فرصة جديدة، ونحن بانتظارك.",
    titleEn: "Your circle is waiting",
    bodyEn: "We missed you at the circle. The next session is a fresh start, and we're waiting for you.",
  },
};

/** The push services browsers use: a subscription to any other host is refused (the server only posts to these) */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /^([a-z0-9-]+\.)*push\.services\.mozilla\.com$/, /^([a-z0-9-]+\.)*push\.apple\.com$/, /^([a-z0-9-]+\.)*notify\.windows\.com$/];

/** Whether a push endpoint is an https address of a known push service */
export function isPushEndpoint(endpoint: string): boolean {
  try {
    const url = new URL(endpoint);
    return url.protocol === "https:" && url.port === "" && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}
