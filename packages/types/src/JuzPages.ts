/**
 * Where each juz starts in the Madinah mushaf (604 pages). A page belongs to
 * the juz it starts in, as the page headers of the printed mushaf show.
 */
export const JUZ_START_PAGES: readonly number[] = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462,
  482, 502, 522, 542, 562, 582,
];

export const MUSHAF_PAGES = 604;

/** The juz (1 to 30) a page belongs to. */
export function juzOfPage(page: number): number {
  let juz = 1;
  for (let i = 0; i < JUZ_START_PAGES.length; i++) {
    if (page >= JUZ_START_PAGES[i]!) juz = i + 1;
  }
  return juz;
}

/** The first and last page of a juz. */
export function juzPageRange(juz: number): { from: number; to: number } {
  const from = JUZ_START_PAGES[juz - 1]!;
  const next = JUZ_START_PAGES[juz];
  return { from, to: next === undefined ? MUSHAF_PAGES : next - 1 };
}
