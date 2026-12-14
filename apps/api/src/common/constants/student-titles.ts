import { LEVEL_TITLES, isLevelTitle } from "@halaqat/types";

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
  if (currentTitle && !isLevelTitle(currentTitle)) return currentTitle;
  return getTitleKeyForLevel(newLevel);
}
