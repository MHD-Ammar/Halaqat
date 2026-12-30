/**
 * Review at home (reference study, part 4): the student says "I reviewed
 * today" and picks the pages. It is the student's own word, so it gives small
 * activity points once a day and never changes how well a page is held; only
 * the teacher and the examiner decide that. Pure functions, unit-tested.
 */

import { HOME_REVIEW, MUSHAF_PAGES } from "@halaqat/types";

/** Why these pages can't be a home review, or null when they can. */
export function homeReviewPagesProblem(pages: readonly number[]): string | null {
  if (pages.length === 0) return "Pick at least one page you reviewed";
  if (pages.length > HOME_REVIEW.maxPages) return "That's too many pages for one day's review";
  if (pages.some((p) => !Number.isInteger(p) || p < 1 || p > MUSHAF_PAGES)) return "A page is a number from 1 to 604";
  if (new Set(pages).size !== pages.length) return "Each page once";
  return null;
}
