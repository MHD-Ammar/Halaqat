/**
 * How well each memorized page is held (its "stability", ثبات), from the
 * recitations a teacher recorded. Pure functions, unit-tested.
 *
 * The model is FSRS (the open spaced-repetition algorithm Anki uses), through
 * the ts-fsrs library: every recitation of a page is a review graded from its
 * quality and mistakes. What is stored per page is the result of replaying
 * them in order, so a change to these rules only needs a rebuild. How likely
 * the page is to be recalled is worked out when it is read, so nothing has to
 * run at night to lower the numbers.
 */

import { juzOfPage, juzPageRange, RecitationQuality } from "@halaqat/types";
import {
  createEmptyCard,
  default_w,
  forgetting_curve,
  fsrs,
  generatorParameters,
  type Grade,
  Rating,
  type Card,
} from "ts-fsrs";

/** The recall a mosque aims for when nothing else is set: a page is due below it. */
export const DEFAULT_RETENTION = 0.9;

/**
 * Labels a stability score (0 to 100) gets: "stable" from 85, "soon" from 70,
 * below that "calling". They are fixed on purpose: the map's colours and the
 * parents' words mean the same thing in every mosque. The mosque's recall aim
 * only decides which pages are due for review today, so with a high aim a
 * "stable" juz can still have a page in today's review.
 */
export const STABLE_FROM = 85;
export const SOON_FROM = 70;

/** This many mistakes on a page or more lower its grade by one. */
export const MISTAKES_LOWER_GRADE = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

const scheduler = fsrs(
  generatorParameters({ request_retention: DEFAULT_RETENTION, enable_fuzz: false, enable_short_term: false }),
);

/** One recitation of a page, as the teacher recorded it. */
export interface PageReview {
  quality: string;
  mistakesCount: number;
  recitedAt: Date;
}

/** What is kept for a page: the model's state after its last recitation. */
export interface PageMemoryState {
  stability: number;
  difficulty: number;
  state: number;
  reps: number;
  lapses: number;
  lastReview: Date;
  /** Recited at least once well enough to count as memorized */
  learned: boolean;
}

const GRADE_BY_QUALITY: Record<string, Grade> = {
  [RecitationQuality.EXCELLENT]: Rating.Easy,
  [RecitationQuality.VERY_GOOD]: Rating.Good,
  [RecitationQuality.GOOD]: Rating.Hard,
  [RecitationQuality.ACCEPTABLE]: Rating.Hard,
  [RecitationQuality.POOR]: Rating.Again,
};

/** The grade a recitation gives its page: from its quality, one lower for many mistakes. */
export function gradeFor(quality: string, mistakesCount: number): Grade {
  const grade = GRADE_BY_QUALITY[quality] ?? Rating.Again;
  if (mistakesCount >= MISTAKES_LOWER_GRADE && grade > Rating.Again) return (grade - 1) as Grade;
  return grade;
}

/** A page's state after all its recitations, oldest first; null when it has none. */
export function replayPage(reviews: readonly PageReview[]): PageMemoryState | null {
  if (reviews.length === 0) return null;
  const ordered = [...reviews].sort((a, b) => a.recitedAt.getTime() - b.recitedAt.getTime());
  let card: Card = createEmptyCard(ordered[0]!.recitedAt);
  let learned = false;
  for (const review of ordered) {
    const grade = gradeFor(review.quality, review.mistakesCount);
    card = scheduler.next(card, review.recitedAt, grade).card;
    if (grade !== Rating.Again) learned = true;
  }
  return {
    stability: card.stability,
    difficulty: card.difficulty,
    state: card.state,
    reps: card.reps,
    lapses: card.lapses,
    lastReview: card.last_review ?? ordered.at(-1)!.recitedAt,
    learned,
  };
}

/** How likely the page is to be recalled at `now`, from 0 to 1. */
export function recallAt(state: Pick<PageMemoryState, "stability" | "lastReview">, now: Date): number {
  if (state.stability <= 0) return 0;
  const days = Math.max(0, (now.getTime() - state.lastReview.getTime()) / DAY_MS);
  return forgetting_curve(default_w, days, state.stability);
}

export type StabilityLabel = "stable" | "soon" | "calling";

/** The label of a stability score from 0 to 100. */
export function stabilityLabel(score: number): StabilityLabel {
  if (score >= STABLE_FROM) return "stable";
  if (score >= SOON_FROM) return "soon";
  return "calling";
}

export interface StoredPage extends PageMemoryState {
  page: number;
}

export interface JuzStability {
  juz: number;
  /** Mean recall of the memorized pages today, 0 to 100; null when none is memorized */
  score: number | null;
  label: StabilityLabel | null;
  learnedPages: number;
  totalPages: number;
}

/** Each juz's stability: the mean recall of its memorized pages, as a whole number from 0 to 100. */
export function juzStability(pages: readonly StoredPage[], now: Date): JuzStability[] {
  const recalls = new Map<number, number[]>();
  for (const p of pages) {
    if (!p.learned) continue;
    const juz = juzOfPage(p.page);
    const list = recalls.get(juz) ?? [];
    list.push(recallAt(p, now));
    recalls.set(juz, list);
  }
  return Array.from({ length: 30 }, (_, i) => {
    const juz = i + 1;
    const { from, to } = juzPageRange(juz);
    const list = recalls.get(juz) ?? [];
    const score = list.length ? Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 100) : null;
    return {
      juz,
      score,
      label: score === null ? null : stabilityLabel(score),
      learnedPages: list.length,
      totalPages: to - from + 1,
    };
  });
}

/** Juz' memorized in full and held firmly (the "a juz held" badge) */
export function heldJuzCount(juz: readonly JuzStability[]): number {
  return juz.filter((j) => j.learnedPages === j.totalPages && (j.score ?? 0) >= STABLE_FROM).length;
}

/**
 * The review that is due: memorized pages whose recall has fallen under the
 * mosque's aim, weakest first, as many as the student reviews at once, in
 * mushaf order. A page recited today is never due the same day.
 */
export function dueReviewPages(
  pages: readonly StoredPage[],
  now: Date,
  limit: number,
  retention: number = DEFAULT_RETENTION,
  recitedToday: (lastReview: Date) => boolean = () => false,
): number[] {
  if (limit <= 0) return [];
  return pages
    .filter((p) => p.learned && !recitedToday(p.lastReview))
    .map((p) => ({ page: p.page, recall: recallAt(p, now) }))
    .filter((p) => p.recall < retention)
    .sort((a, b) => a.recall - b.recall || a.page - b.page)
    .slice(0, limit)
    .map((p) => p.page)
    .sort((a, b) => a - b);
}
