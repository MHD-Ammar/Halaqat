/**
 * The next lesson and the review that is due, from a memorization plan and
 * the student's recitations. Pure functions, unit-tested.
 */

export const FIRST_PAGE = 1;
export const LAST_PAGE = 604;
/** New pages a study day a plan may ask for: half a page, or whole pages */
export const NEW_PAGE_STEPS = [0.5, 1, 2, 3, 4, 5];

export interface PlanShape {
  direction: "forward" | "backward";
  startPage: number;
  targetPage: number | null;
  newPages: number;
  reviewPages: number;
  studyDays: number[];
}

export interface RecitedPage {
  pageNumber: number;
  type: "NEW_LESSON" | "REVIEW";
  quality: string;
  recitedAt: Date;
  /** The mosque's date (YYYY-MM-DD) it was recited on */
  day: string;
}

export interface NextLesson {
  /** The pages of the next lesson, neighbours in reading order (empty when the plan is done) */
  pages: number[];
  /** On a half-page plan: which half of the page is due */
  half: "first" | "second" | null;
  done: boolean;
}

/** A new lesson recited this weakly doesn't count toward memorizing the page. */
const NOT_YET = new Set(["POOR"]);

interface PageLessons {
  /** Passing new-lesson recitations of the page */
  count: number;
  /** The days they were on, oldest first */
  days: string[];
}

/** Each page's passing new-lesson recitations. */
function pageLessons(recited: RecitedPage[]): Map<number, PageLessons> {
  const byPage = new Map<number, PageLessons>();
  for (const r of recited) {
    if (r.type !== "NEW_LESSON" || NOT_YET.has(r.quality)) continue;
    const entry = byPage.get(r.pageNumber) ?? { count: 0, days: [] };
    entry.count++;
    if (!entry.days.includes(r.day)) entry.days.push(r.day);
    byPage.set(r.pageNumber, entry);
  }
  for (const entry of byPage.values()) entry.days.sort();
  return byPage;
}

/**
 * Pages memorized: recited once as a passing new lesson. On a half-page plan
 * the page being learned now needs both halves (two lessons); pages behind
 * it, which the student has moved past, count after one, so switching a
 * plan to half a page a day keeps the progress made before.
 */
export function memorizedPages(plan: PlanShape, recited: RecitedPage[]): Set<number> {
  const lessons = pageLessons(recited);
  const memorized = new Set(lessons.keys());
  if (plan.newPages < 1) {
    const order = planPages(plan);
    let frontier = -1;
    order.forEach((p, i) => {
      if (memorized.has(p)) frontier = i;
    });
    const edge = order[frontier];
    if (edge !== undefined && (lessons.get(edge)?.count ?? 0) < 2) memorized.delete(edge);
  }
  return memorized;
}

/** Pages of the plan in its own order, from its start to its target (or the mushaf's end). */
export function planPages(plan: PlanShape): number[] {
  const step = plan.direction === "forward" ? 1 : -1;
  const end = plan.targetPage ?? (plan.direction === "forward" ? LAST_PAGE : FIRST_PAGE);
  const pages: number[] = [];
  for (let p = plan.startPage; step > 0 ? p <= end : p >= end; p += step) pages.push(p);
  return pages;
}

/**
 * The next pages to memorize: from the first page of the plan not memorized
 * yet, as many as the plan gives a day, stopping at a page already memorized
 * so the lesson is one stretch of neighbouring pages.
 */
export function nextLesson(plan: PlanShape, recited: RecitedPage[]): NextLesson {
  const memorized = memorizedPages(plan, recited);
  const order = planPages(plan);
  const first = order.findIndex((p) => !memorized.has(p));
  if (first < 0) return { pages: [], half: null, done: true };
  if (plan.newPages < 1) {
    const page = order[first]!;
    const halvesSoFar = pageLessons(recited).get(page)?.count ?? 0;
    return { pages: [page], half: halvesSoFar === 0 ? "first" : "second", done: false };
  }
  const pages: number[] = [];
  for (let i = first; i < order.length && pages.length < plan.newPages && !memorized.has(order[i]!); i++) {
    pages.push(order[i]!);
  }
  return { pages: pages.sort((a, b) => a - b), half: null, done: false };
}

/**
 * The review that is due: the memorized pages of the plan reviewed least
 * recently (never reviewed first), as many as the plan gives a day, in
 * mushaf order. A page memorized today isn't reviewed the same day.
 */
export function dueReview(plan: PlanShape, recited: RecitedPage[], today: string): number[] {
  if (plan.reviewPages <= 0) return [];
  const memorized = memorizedPages(plan, recited);
  const lessons = pageLessons(recited);
  const inPlan = new Set(planPages(plan));
  const lastSeen = new Map<number, number>();
  for (const r of recited) {
    const t = r.recitedAt.getTime();
    if (t > (lastSeen.get(r.pageNumber) ?? -Infinity)) lastSeen.set(r.pageNumber, t);
  }
  const learnedToday = (p: number) => (lessons.get(p)?.days.at(-1) ?? "") >= today;
  return [...memorized]
    .filter((p) => inPlan.has(p) && !learnedToday(p))
    .sort((a, b) => (lastSeen.get(a) ?? -Infinity) - (lastSeen.get(b) ?? -Infinity) || a - b)
    .slice(0, plan.reviewPages)
    .sort((a, b) => a - b);
}

/** How far the student is: memorized pages of the plan, and its size. */
export function planProgress(plan: PlanShape, recited: RecitedPage[]): { memorized: number; total: number } {
  const memorized = memorizedPages(plan, recited);
  const pages = planPages(plan);
  return { memorized: pages.filter((p) => memorized.has(p)).length, total: pages.length };
}

/** Whether a date (YYYY-MM-DD) is one of the plan's study days (0 = Sunday). */
export function isStudyDay(plan: Pick<PlanShape, "studyDays">, day: string): boolean {
  return plan.studyDays.includes(new Date(`${day}T00:00:00Z`).getUTCDay());
}
