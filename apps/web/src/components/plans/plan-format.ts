import { joinList } from "@/lib/utils";

/** Mushaf pages as runs of neighbouring pages: [585, 586, 590] → [[585, 586], [590, 590]]. */
export function pageRuns(pages: number[]): [number, number][] {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const page of sorted) {
    const last = runs.at(-1);
    if (last && page === last[1] + 1) last[1] = page;
    else runs.push([page, page]);
  }
  return runs;
}

/** "585–586، 590" (Arabic) or "585–586, 590" */
export function pagesText(pages: number[], locale: string): string {
  return joinList(
    pageRuns(pages).map(([from, to]) => (from === to ? `${from}` : `${from}–${to}`)),
    locale,
  );
}

/** Week days as stored: 0 = Sunday to 6 = Saturday; listed from Saturday as most circles count the week. */
export const WEEK_FROM_SATURDAY = [6, 0, 1, 2, 3, 4, 5];
