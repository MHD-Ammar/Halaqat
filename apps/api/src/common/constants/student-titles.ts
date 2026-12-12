export const LEVEL_TITLES: Record<number, string> = {
  1: 'beginner',
  3: 'learner',
  5: 'diligent',
  7: 'outstanding',
  10: 'rising_hafiz',
  13: 'distinguished_hafiz',
  15: 'circle_star',
  18: 'quran_champion',
  20: 'legend',
};

export function getTitleKeyForLevel(level: number): string {
  let bestTitleKey = LEVEL_TITLES[1]!;
  for (const [minLevel, key] of Object.entries(LEVEL_TITLES)) {
    if (level >= Number(minLevel)) {
      bestTitleKey = key;
    }
  }
  return bestTitleKey;
}

/**
 * Title to show after a level-up. A level title is upgraded to the new level's
 * title; a title the student chose (store item, milestone reward) is kept.
 */
export function titleAfterLevelUp(currentTitle: string | null, newLevel: number): string {
  const levelTitles = new Set(Object.values(LEVEL_TITLES));
  if (currentTitle && !levelTitles.has(currentTitle)) return currentTitle;
  return getTitleKeyForLevel(newLevel);
}
