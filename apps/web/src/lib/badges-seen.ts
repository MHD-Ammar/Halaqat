/**
 * Which badges a student has already been shown, kept on the phone per student
 * (siblings may share one), so the achievements page marks as new only the
 * badges earned in the background, while the app was closed. It keeps the ids
 * already shown, not a time, since a phone's clock may be off. Storage that
 * is blocked or holds something else only means no badge shows as new.
 */

import { parseIds, readIds, readStored as read, writeStored as write } from "./stored-ids";

const seenKey = (studentId: string) => `halaqat.badgesSeen.${studentId}`;
const celebratedKey = (studentId: string) => `halaqat.badgesCelebrated.${studentId}`;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

interface UnlockedBadge {
  id: string;
  unlockedAt: string;
}

/** Badges shown in the unlock window: never marked new on the page afterwards */
export function markBadgesCelebrated(studentId: string, ids: readonly string[]): void {
  const kept = readIds(celebratedKey(studentId));
  for (const id of ids) kept.add(id);
  write(celebratedKey(studentId), JSON.stringify([...kept]));
}

/**
 * The badges unlocked that the student hasn't been shown yet, and adds them
 * all to the ones shown. With nothing kept on this phone yet, a badge from the
 * week before the newest unlock (by the server's time) is still news.
 */
export function takeNewBadges(studentId: string, unlocked: readonly UnlockedBadge[]): Set<string> {
  const stored = read(seenKey(studentId));
  const shownBefore = stored ? parseIds(stored) : null;
  // Remember what is shown now; when that can't be saved (blocked or full
  // storage), or the old list is unreadable, mark nothing, or the same badges
  // would read as new on every visit
  const saved = write(seenKey(studentId), JSON.stringify([...new Set([...(shownBefore ?? []), ...unlocked.map((b) => b.id)])]));
  if (stored === undefined || !saved || (stored !== null && shownBefore === null)) return new Set();
  const firstVisit = stored === null;
  const shown = new Set(shownBefore ?? []);
  const celebrated = readIds(celebratedKey(studentId));
  for (const id of celebrated) shown.add(id);
  let fresh: string[];
  if (firstVisit) {
    const newest = unlocked.reduce((max, b) => (b.unlockedAt > max ? b.unlockedAt : max), "");
    const since = newest ? new Date(Date.parse(newest) - WEEK_MS).toISOString() : "";
    fresh = unlocked.filter((b) => b.unlockedAt > since && !shown.has(b.id)).map((b) => b.id);
  } else {
    fresh = unlocked.filter((b) => !shown.has(b.id)).map((b) => b.id);
  }
  // Celebrated badges this list holds are in the seen list now; keep the others
  const inList = new Set(unlocked.map((b) => b.id));
  write(celebratedKey(studentId), JSON.stringify([...celebrated].filter((id) => !inList.has(id))));
  return new Set(fresh);
}
