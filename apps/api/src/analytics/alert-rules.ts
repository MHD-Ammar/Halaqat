/**
 * The supervisor's early warning list (reference study: "who is falling
 * behind or drifting away?"): simple rules, each with a suggested step,
 * instead of a wall of numbers.
 */

import { RecitationQuality } from "@halaqat/types";

import { daysBetween } from "../common/utils/mosque-day";

export enum AlertKind {
  /** Missed the last two sessions in a row */
  ABSENT_TWICE = "ABSENT_TWICE",
  /** No recitation for 10 days or more while the circle meets */
  NO_RECITATION = "NO_RECITATION",
  /** The last three sittings were graded clearly below the three before */
  QUALITY_DROP = "QUALITY_DROP",
}

export const NO_RECITATION_DAYS = 10;

/** Grades as numbers, best first, to compare averages */
const QUALITY_SCORE: Record<RecitationQuality, number> = {
  [RecitationQuality.EXCELLENT]: 4,
  [RecitationQuality.VERY_GOOD]: 3,
  [RecitationQuality.GOOD]: 2,
  [RecitationQuality.ACCEPTABLE]: 1,
  [RecitationQuality.POOR]: 0,
};

export interface StudentFacts {
  /** Attended or not, newest first; excused sessions and rest days left out */
  attended: boolean[];
  /** The day of the latest recitation, or null */
  lastRecitation: string | null;
  /** The first session they came to in their circle now, counted from when there is no recitation; null when they haven't come yet */
  joined: string | null;
  /** The circle held a session in the last ten days */
  circleMeets: boolean;
  /** Each sitting's page grades (one session), newest sitting first */
  sittings: RecitationQuality[][];
}

export interface Alert {
  kind: AlertKind;
  /** Sessions missed in a row, or days without a recitation */
  count?: number;
}

const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** The alerts for one student, the most pressing first. */
export function studentAlerts(facts: StudentFacts, today: string): Alert[] {
  const alerts: Alert[] = [];

  let missed = 0;
  while (missed < facts.attended.length && !facts.attended[missed]) missed++;
  if (missed >= 2) alerts.push({ kind: AlertKind.ABSENT_TWICE, count: missed });

  const since = facts.lastRecitation ?? facts.joined;
  const quietDays = since === null ? 0 : daysBetween(since, today);
  if (facts.circleMeets && quietDays >= NO_RECITATION_DAYS) {
    alerts.push({ kind: AlertKind.NO_RECITATION, count: quietDays });
  }

  // A sitting's pages count as one grade, so one long session can't raise it alone
  const sittings = facts.sittings.filter((s) => s.length > 0);
  if (sittings.length >= 6) {
    const scores = sittings.map((s) => avg(s.map((q) => QUALITY_SCORE[q])));
    if (avg(scores.slice(0, 3)) <= avg(scores.slice(3, 6)) - 1) alerts.push({ kind: AlertKind.QUALITY_DROP });
  }
  return alerts;
}
