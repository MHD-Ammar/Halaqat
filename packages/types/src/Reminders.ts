/**
 * Gentle reminders (ADR 0004): one a day at most, at a time the student picks,
 * never at night. The API and the screens share these limits.
 */
export const REMINDER = {
  /** The first time a reminder can be set to (the mosque's clock) */
  earliest: "07:00",
  /** The last time a reminder can be set to */
  latest: "20:45",
  /** Reminder times go by quarter hours */
  stepMinutes: 15,
  /** How many days after an absence "don't miss twice" still comes */
  comeBackWithinDays: 7,
  /** How long after the picked time a reminder still goes (a time saved later that day waits for tomorrow) */
  windowMinutes: 30,
  /** Quiet from this time until `earliest` */
  quietFrom: "21:00",
} as const;

/** Minutes after midnight for "HH:MM" */
export function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

/** Whether a time is one a reminder can be set to ("HH:MM", a quarter hour, 07:00 to 20:45) */
export function isReminderTime(time: unknown): time is string {
  if (typeof time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return false;
  const minutes = minutesOf(time);
  return minutes % REMINDER.stepMinutes === 0 && minutes >= minutesOf(REMINDER.earliest) && minutes <= minutesOf(REMINDER.latest);
}

/** Every time a reminder can be set to, in order */
export function reminderTimes(): string[] {
  const times: string[] = [];
  for (let m = minutesOf(REMINDER.earliest); m <= minutesOf(REMINDER.latest); m += REMINDER.stepMinutes) {
    times.push(`${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
  }
  return times;
}

/** The student's reminder as the app shows it */
export interface ReminderSettings {
  /** The picked time ("HH:MM"), or null when the daily reminder is off */
  time: string | null;
  /** The server's public push key, or null when it sends no pushes */
  pushKey: string | null;
  /** Whether the device that asked (by its push endpoint) gets the student's reminders */
  here: boolean;
}

export const REMINDER_MESSAGES = {
  invalidTime: "A reminder time is a quarter hour from 07:00 to 20:45",
  oldKey: "This page's notification key is out of date; reload the page and try again",
} as const;
