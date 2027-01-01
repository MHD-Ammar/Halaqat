import { EntityManager, Raw } from "typeorm";

import { Mosque } from "../../mosques/entities/mosque.entity";

/**
 * The date (YYYY-MM-DD) it is now in a time zone. An unknown zone counts as
 * UTC, so a bad setting never stops the app.
 */
export function dayInTimeZone(timeZone: string | null | undefined, now: Date = new Date()): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: knownTimeZone(timeZone),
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

/**
 * The time ("HH:MM", 24-hour) it is now in a time zone. An unknown zone counts
 * as UTC, as for the day.
 */
export function timeInTimeZone(timeZone: string | null | undefined, now: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: knownTimeZone(timeZone),
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(now);
    const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
    return `${part("hour")}:${part("minute")}`;
  } catch {
    return now.toISOString().slice(11, 16);
  }
}

/** A real day (YYYY-MM-DD) in the years the app can mean (2000 to 2100) */
export function isPlausibleDay(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !isRealDay(day)) return false;
  const year = Number(day.slice(0, 4));
  return year >= 2000 && year <= 2100;
}

/**
 * The zone's name when it is one this machine knows, otherwise UTC: the one
 * place that decides a mosque's zone, for its days here and in SQL (which
 * refuses an unknown name)
 */
export function knownTimeZone(timeZone: string | null | undefined): string {
  // Names only: SQL reads an offset such as "+03:00" with the sign turned round
  if (!timeZone || /^[+\-\d]/.test(timeZone)) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return timeZone;
  } catch {
    return "UTC";
  }
}

/**
 * The mosque's time zone, which decides where its days start and end: the one
 * place that decides it, for its days here and in SQL (AT TIME ZONE). A name
 * this machine or Postgres doesn't know, or an offset, counts as UTC.
 */
export async function mosqueTimeZone(manager: EntityManager, mosqueId: string): Promise<string> {
  const mosque = await manager.findOne(Mosque, { where: { id: mosqueId }, select: ["id", "timeZone"] });
  const timeZone = knownTimeZone(mosque?.timeZone);
  if (timeZone === "UTC") return timeZone;
  let known = postgresKnows.get(timeZone);
  if (known === undefined) {
    // Postgres reads its whole zone list for this, so each name is asked once
    const rows: unknown[] = await manager.query(`SELECT 1 FROM pg_timezone_names WHERE name = $1 LIMIT 1`, [timeZone]);
    known = rows.length > 0;
    postgresKnows.set(timeZone, known);
  }
  return known ? timeZone : "UTC";
}

/** Zone names Postgres knows (or not), as asked; the list doesn't change while the app runs */
const postgresKnows = new Map<string, boolean>();

/** Today's date in the mosque's time zone. */
export async function mosqueToday(manager: EntityManager, mosqueId: string, now: Date = new Date()): Promise<string> {
  return dayInTimeZone(await mosqueTimeZone(manager, mosqueId), now);
}

/**
 * Today in the mosque's time zone as the local-midnight Date that TypeORM
 * reads and writes for a date column (sessions): the server's clock isn't the
 * mosque's, so after midnight in the mosque its sessions belong to the new day.
 * With no mosque (a platform-wide count) it is the UTC today.
 */
export async function mosqueMidnight(manager: EntityManager, mosqueId?: string | null): Promise<Date> {
  return localMidnightOf(mosqueId ? await mosqueToday(manager, mosqueId) : dayInTimeZone(undefined));
}

/** The day (YYYY-MM-DD) of a local-midnight Date, as localMidnightOf made it */
export function localDayOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear()).padStart(4, "0")}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** A day (YYYY-MM-DD) as the local-midnight Date that TypeORM writes to a date column as that day */
export function localMidnightOf(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  const midnight = new Date(2000, 0, 1);
  // setFullYear keeps years under 100 as they are (the Date constructor reads them as 19xx)
  midnight.setFullYear(year!, month! - 1, date!);
  return midnight;
}

/** How far a time zone's clock is ahead of UTC at a moment, in milliseconds */
function zoneOffsetMs(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"), part("second")) - at.getTime();
}

/**
 * The moment a day starts in a time zone (UTC when none, or an unknown one):
 * for timestamp columns such as when points were given, where a date column
 * takes `mosqueMidnight` instead.
 */
export function dayStartIn(timeZone: string | null | undefined, day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  const utcMidnight = new Date(Date.UTC(year!, month! - 1, date!));
  let zone: string;
  try {
    zone = knownTimeZone(timeZone);
    zoneOffsetMs(zone, utcMidnight);
  } catch {
    return utcMidnight;
  }
  // Midnight under each offset the zone has around that night; the day starts
  // at the one that is that day while the moment before it is not (where the
  // clock jumps at midnight, the day starts at the jump)
  const DAY_MS = 24 * 60 * 60 * 1000;
  const candidates = [-DAY_MS, 0, DAY_MS].map((shift) => new Date(utcMidnight.getTime() - zoneOffsetMs(zone, new Date(utcMidnight.getTime() + shift))));
  const starts = candidates.filter((at) => dayInTimeZone(zone, at) === day && dayInTimeZone(zone, new Date(at.getTime() - 1)) !== day);
  if (starts.length > 0) return new Date(Math.min(...starts.map((at) => at.getTime())));
  // A day the zone skips (Samoa's 2011-12-30) starts and ends at the jump past it
  const later = candidates.filter((at) => dayInTimeZone(zone, at) > day);
  if (later.length > 0) return new Date(Math.min(...later.map((at) => at.getTime())));
  // Correct once more where the zone's offset changes during that night
  const guess = candidates[1]!;
  return new Date(utcMidnight.getTime() - zoneOffsetMs(zone, guess));
}

/** The moment the mosque's today started (all mosques: UTC's today) */
export async function mosqueDayStart(manager: EntityManager, mosqueId?: string | null): Promise<Date> {
  const timeZone = mosqueId ? await mosqueTimeZone(manager, mosqueId) : undefined;
  return dayStartIn(timeZone, dayInTimeZone(timeZone));
}

/**
 * A find() condition for a timestamp column, which holds UTC without a zone:
 * at or after a moment, given as UTC text whatever the server's own zone.
 */
export function atOrAfterMoment(moment: Date) {
  return Raw((column) => atOrAfterMomentSql(column, "moment"), { moment: moment.toISOString() });
}

/** The same condition for a query builder: pass the moment's toISOString() as `param` */
export function atOrAfterMomentSql(column: string, param: string): string {
  return `${column} >= (:${param}::timestamptz AT TIME ZONE 'UTC')`;
}

/** The moment the mosque's week (from Saturday) started */
export async function mosqueWeekStart(manager: EntityManager, mosqueId: string): Promise<Date> {
  const timeZone = await mosqueTimeZone(manager, mosqueId);
  return dayStartIn(timeZone, weekStartOf(dayInTimeZone(timeZone)));
}

/** Whether a session belongs to a week of the mosque that is already over */
export async function sessionWeekIsOver(manager: EntityManager, sessionId: string, mosqueId: string): Promise<boolean> {
  const rows: Array<{ day: string }> = await manager.query(
    `SELECT to_char(date, 'YYYY-MM-DD') AS day FROM session WHERE id = $1 AND mosque_id = $2 AND deleted_at IS NULL`,
    [sessionId, mosqueId],
  );
  const day = rows[0]?.day;
  return !!day && weekStartOf(day) < weekStartOf(await mosqueToday(manager, mosqueId));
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
