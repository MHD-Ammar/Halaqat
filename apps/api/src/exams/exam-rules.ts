/**
 * Scoring an exam by the mosque's rules. Pure functions, unit-tested; the
 * server is the only place a score is worked out.
 *
 * Each part starts at 100 and loses the mosque's deduction for every mistake.
 * The current part's questions share one 100; each earlier part tested
 * (cumulative) has its own 100, and their average is the cumulative score.
 * The final score is the current part's, or the average of it and the
 * cumulative score. The student passes with a final score at the mosque's
 * pass mark and the current part at its own mark.
 */

import { ExamQuestionType, ExamRules, juzPageRange, MistakeCounts, MistakeType } from "@halaqat/types";

export const FULL_SCORE = 100;

export interface QuestionInput {
  type: ExamQuestionType;
  juzNumber: number;
  mistakes: MistakeCounts;
}

export interface ExamScore {
  currentPartScore: number;
  /** null when no earlier part was tested */
  cumulativeScore: number | null;
  finalScore: number;
  passed: boolean;
  /** Each question's 100 less its own mistakes, in the order given */
  questionScores: number[];
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** The points one set of mistakes takes off. */
export function deductionFor(rules: ExamRules, mistakes: MistakeCounts): number {
  let total = 0;
  for (const type of Object.values(MistakeType)) total += (mistakes[type] ?? 0) * rules.deductions[type];
  return total;
}

/** The exam's scores by the mosque's rules. There is at least one current-part question. */
export function scoreExam(rules: ExamRules, questions: readonly QuestionInput[]): ExamScore {
  const partScore = (list: readonly QuestionInput[]) =>
    Math.max(0, FULL_SCORE - list.reduce((sum, q) => sum + deductionFor(rules, q.mistakes), 0));

  const current = questions.filter((q) => q.type === ExamQuestionType.CURRENT_PART);
  const currentPartScore = round1(partScore(current));

  const byJuz = new Map<number, QuestionInput[]>();
  for (const q of questions) {
    if (q.type !== ExamQuestionType.CUMULATIVE) continue;
    byJuz.set(q.juzNumber, [...(byJuz.get(q.juzNumber) ?? []), q]);
  }
  const juzScores = [...byJuz.values()].map(partScore);
  const cumulativeScore = juzScores.length ? round1(juzScores.reduce((a, b) => a + b, 0) / juzScores.length) : null;

  const finalScore = round1(cumulativeScore === null ? currentPartScore : (currentPartScore + cumulativeScore) / 2);
  return {
    currentPartScore,
    cumulativeScore,
    finalScore,
    passed: currentPartScore >= rules.partPassScore && finalScore >= rules.examPassScore,
    questionScores: questions.map((q) => round1(Math.max(0, FULL_SCORE - deductionFor(rules, q.mistakes)))),
  };
}

/** A question as the examiner marked it, before scoring. */
export interface MarkedQuestion {
  type: ExamQuestionType;
  juzNumber: number;
  fromPage?: number;
  toPage?: number;
  words?: ReadonlyArray<{
    pageNumber: number;
    mistakeType: MistakeType;
    wordLocation?: string;
    surahNumber?: number;
    ayahNumber?: number;
    wordPosition?: number;
  }>;
  mistakes?: MistakeCounts;
}

/** Why a set of questions can't be scored for an exam on `examJuz`, or null when it can. */
export function questionsProblem(rules: ExamRules, examJuz: number, questions: readonly MarkedQuestion[]): string | null {
  if (!questions.some((q) => q.type === ExamQuestionType.CURRENT_PART)) {
    return "An exam needs at least one question from the part being tested";
  }
  // A word can carry one mistake in the whole exam, even where two questions share a page
  const examWords = new Set<string>();
  for (const q of questions) {
    if (q.type === ExamQuestionType.CURRENT_PART && q.juzNumber !== examJuz) {
      return "Questions on the part being tested must be from that part";
    }
    if (q.type === ExamQuestionType.CUMULATIVE) {
      if (!rules.cumulativeEnabled) return "This mosque's exams don't test earlier parts";
      if (q.juzNumber === examJuz) return "An earlier part can't be the part being tested";
    }
    const hasPages = q.fromPage !== undefined || q.toPage !== undefined;
    if (hasPages) {
      if (q.fromPage === undefined || q.toPage === undefined || q.fromPage > q.toPage) {
        return "A question's pages need a first and a last page, in order";
      }
      const { from, to } = juzPageRange(q.juzNumber);
      if (q.fromPage < from || q.toPage > to) return "A question's pages must be inside its juz";
      if (q.words?.some((w) => w.pageNumber < q.fromPage! || w.pageNumber > q.toPage!)) {
        return "A mistake must be on one of the question's pages";
      }
      if (q.words?.some((w) => w.wordLocation !== undefined && w.wordLocation !== `${w.surahNumber}:${w.ayahNumber}:${w.wordPosition}`)) {
        return "A mistake's word doesn't match its surah, ayah and position";
      }
      for (const w of q.words ?? []) {
        const location = `${w.surahNumber}:${w.ayahNumber}:${w.wordPosition}`;
        if (examWords.has(location)) return "A word can have one mistake in an exam";
        examWords.add(location);
      }
    } else if (q.words?.length) {
      return "Mistakes on words need the question's pages";
    }
  }
  return null;
}

/** A question's mistakes by type: from its words when it was asked on the mushaf. */
export function questionMistakes(q: MarkedQuestion): MistakeCounts {
  if (q.fromPage === undefined) return { ...(q.mistakes ?? {}) };
  const counts: MistakeCounts = {};
  for (const w of q.words ?? []) counts[w.mistakeType] = (counts[w.mistakeType] ?? 0) + 1;
  return counts;
}
