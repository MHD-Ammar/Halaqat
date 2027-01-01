/**
 * Season rules (ADR 0003): 8 Saturday weeks, never overlapping, set ahead of
 * time so no week already under way changes.
 */

import { SEASON } from "@halaqat/types";

import { addDays, daysBetween, isRealDay, weekStartOf } from "../common/utils/mosque-day";

/** Why a season can't start on this day, or null when it can. */
export function seasonStartProblem(startsOn: string, today: string): string | null {
  if (!isRealDay(startsOn)) return "A season's start must be a real date";
  if (weekStartOf(startsOn) !== startsOn) return "A season starts on a Saturday";
  // A week already under way keeps its league as it started
  if (startsOn <= today) return "A season starts after today";
  if (daysBetween(today, startsOn) > SEASON.startsWithinDays) return "A season can start up to a year ahead";
  return null;
}

/** The week of the season a day falls in (1 to 8) */
export function seasonWeek(startsOn: string, day: string): number {
  return Math.floor(daysBetween(startsOn, day) / 7) + 1;
}

/** Whether a season's ending still shows on a day (for a week after it ends) */
export function showsEnding(endsOn: string, day: string): boolean {
  return day > endsOn && day <= addDays(endsOn, SEASON.endingDays);
}
