/**
 * Circle challenge rules (reference study, part 5): the circle's progress is
 * the sum of each student's work, counted up to a weekly cap per student, so
 * the goal belongs to everyone and no one carries it alone.
 */

import { daysBetween } from "../common/utils/mosque-day";

/** The longest challenge, in days (about two months) */
export const MAX_CHALLENGE_DAYS = 62;

/** One student's work in one week (Saturday to Friday) */
export interface WeekWork {
  studentId: string;
  weekStart: string;
  amount: number;
}

export interface ChallengeProgress {
  /** The circle's total, each student's weeks capped */
  total: number;
  /** Each student's counted total */
  byStudent: Map<string, number>;
}

/** Adds up the circle's work, each student's week counted up to the cap. */
export function challengeProgress(work: WeekWork[], weeklyCap: number): ChallengeProgress {
  const byStudent = new Map<string, number>();
  let total = 0;
  for (const w of work) {
    const counted = Math.min(Math.max(w.amount, 0), weeklyCap);
    total += counted;
    byStudent.set(w.studentId, (byStudent.get(w.studentId) ?? 0) + counted);
  }
  return { total, byStudent };
}

/** Why a challenge's dates can't be used, or null when they can. */
export function challengeDatesProblem(startDate: string, endDate: string, today: string): string | null {
  if (endDate < startDate) return "The challenge can't end before it starts";
  if (daysBetween(startDate, endDate) + 1 > MAX_CHALLENGE_DAYS) {
    return `A challenge can last up to ${MAX_CHALLENGE_DAYS} days`;
  }
  if (endDate < today) return "A challenge can't end in the past";
  // Starting earlier would count work already done and give badges after the fact
  if (startDate < today) return "A challenge starts today or later";
  if (daysBetween(today, startDate) > 365) return "A challenge can start up to a year ahead";
  return null;
}
