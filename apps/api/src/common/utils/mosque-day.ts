import { EntityManager } from "typeorm";

import { Mosque } from "../../mosques/entities/mosque.entity";

/**
 * The date (YYYY-MM-DD) it is now in a time zone. An unknown zone counts as
 * UTC, so a bad setting never stops the app.
 */
export function dayInTimeZone(timeZone: string | null | undefined, now: Date = new Date()): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    return now.toISOString().split("T")[0]!;
  }
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** The mosque's time zone, which decides where its days start and end. */
export async function mosqueTimeZone(manager: EntityManager, mosqueId: string): Promise<string | undefined> {
  const mosque = await manager.findOne(Mosque, { where: { id: mosqueId }, select: ["id", "timeZone"] });
  return mosque?.timeZone;
}

/** Today's date in the mosque's time zone. */
export async function mosqueToday(manager: EntityManager, mosqueId: string, now: Date = new Date()): Promise<string> {
  return dayInTimeZone(await mosqueTimeZone(manager, mosqueId), now);
}

/** The day `n` days after a day (before it for a negative `n`). */
export function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Whole days from one day to another (negative when `to` comes first). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Whether a "YYYY-MM-DD" string is a real calendar day (not 2027-02-30). */
export function isRealDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === day;
}

/** The weekday of a day: 0 = Sunday … 6 = Saturday. */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

/** The Saturday a mosque week starts on, for any day in it (weeks run Saturday to Friday). */
export function weekStartOf(day: string): string {
  return addDays(day, -((weekdayOf(day) + 1) % 7));
}
