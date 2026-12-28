import type { CircleChallengeMetric } from "@halaqat/types";

type Translate = (key: string, values?: Record<string, string | number>) => string;

/** "Review 120 pages together", in the CircleGoal translations */
export function goalText(t: Translate, metric: CircleChallengeMetric, target: number): string {
  return t(`goal.${metric}`, { target });
}
