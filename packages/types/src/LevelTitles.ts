/**
 * Level titles: the title key a student gets at each level (the lowest level
 * that earns it). The web translates the key under StudentPortal.titles.
 */
export const LEVEL_TITLES: Readonly<Record<number, string>> = {
  1: "beginner",
  3: "learner",
  5: "diligent",
  7: "outstanding",
  10: "rising_hafiz",
  13: "distinguished_hafiz",
  15: "circle_star",
  18: "quran_champion",
  20: "legend",
};

const LEVEL_TITLE_KEYS = new Set(Object.values(LEVEL_TITLES));

/**
 * True when a title is one of the level titles. A reward title (store item or
 * milestone) must not be one, or the next level-up would replace it.
 */
export function isLevelTitle(title: string | null | undefined): boolean {
  return !!title && LEVEL_TITLE_KEYS.has(title.trim().toLowerCase());
}
