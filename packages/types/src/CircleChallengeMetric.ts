/** What a circle challenge counts (each student's share capped per week) */
export enum CircleChallengeMetric {
  /** Pages reviewed in the circle's sessions */
  REVIEW_PAGES = "REVIEW_PAGES",
  /** New pages memorized in the circle's sessions */
  NEW_PAGES = "NEW_PAGES",
  /** Sessions attended (present or late) */
  ATTENDANCE = "ATTENDANCE",
}

export function isCircleChallengeMetric(value: unknown): value is CircleChallengeMetric {
  return typeof value === "string" && Object.values(CircleChallengeMetric).includes(value as CircleChallengeMetric);
}

/**
 * A weekly cap that lets a circle reach its goal with everyone taking part:
 * the goal spread over the students and weeks, with some room (half again),
 * and never below 1. Offered when staff set a goal.
 */
export function suggestedWeeklyCap(target: number, students: number, days: number): number {
  const weeks = Math.max(1, Math.ceil(days / 7));
  return Math.max(1, Math.ceil((target / Math.max(1, students) / weeks) * 1.5));
}
