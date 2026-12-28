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
