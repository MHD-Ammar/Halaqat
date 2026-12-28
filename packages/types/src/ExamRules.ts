/**
 * How a mosque scores its exams. The server works the score out from these
 * rules; the browser never computes a score (reference study, the new lab).
 */

import { MistakeType } from "./MistakeType";

export interface ExamRules {
  /** Points taken off a part's 100 for each mistake of the type */
  deductions: Record<MistakeType, number>;
  /** The current part needs at least this to pass, whatever the rest */
  partPassScore: number;
  /** The final score needs at least this to pass */
  examPassScore: number;
  /** Whether exams also test earlier parts (cumulative questions) */
  cumulativeEnabled: boolean;
}

export const DEFAULT_EXAM_RULES: ExamRules = {
  deductions: {
    [MistakeType.MEMORIZATION]: 1,
    [MistakeType.TASHKEEL]: 1,
    [MistakeType.TAJWEED]: 0.5,
  },
  partPassScore: 75,
  examPassScore: 70,
  cumulativeEnabled: true,
};

/** A mosque's rules: what it saved, with the defaults for anything it didn't. */
export function examRulesOf(saved: Partial<ExamRules> | null | undefined): ExamRules {
  return {
    ...DEFAULT_EXAM_RULES,
    ...(saved ?? {}),
    deductions: { ...DEFAULT_EXAM_RULES.deductions, ...(saved?.deductions ?? {}) },
  };
}
