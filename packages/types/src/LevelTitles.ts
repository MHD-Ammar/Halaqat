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

/** True when a stored title is exactly one of the level title keys. */
export function isLevelTitle(title: string | null | undefined): boolean {
  return !!title && LEVEL_TITLE_KEYS.has(title);
}

/**
 * True when a new reward title (store item or milestone) would read as a
 * level title, ignoring case and spaces. Such a title would be replaced at
 * the next level-up, so admins can't save one.
 */
export function clashesWithLevelTitle(name: string | null | undefined): boolean {
  return !!name && LEVEL_TITLE_KEYS.has(name.trim().toLowerCase());
}
