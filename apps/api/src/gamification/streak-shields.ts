/**
 * Daily streaks and streak shields.
 *
 * A shield covers one missed day: a student who missed two days in a row needs
 * two shields to keep the streak. Without enough shields the streak starts
 * again at 1 and no shield is used.
 */

import { STREAK_BONUS_PAUSED } from "../common/constants/streak-multiplier";

/** Message when a shield is sold, made or turned on while the streak is paused. */
export const SHIELDS_PAUSED_MESSAGE = "Shields are paused while the streak is paused";

/** Message when a streak badge is made while the streak is paused. */
export const STREAK_BADGES_PAUSED_MESSAGE = "Streak badges are paused while the streak is paused";

/** Whether shields work (sold, earned or used up): not while the streak is paused (ADR 0001). */
export function shieldsInUse(paused: boolean = STREAK_BONUS_PAUSED): boolean {
  return !paused;
}

/** Shields that keep a streak: none while the streak is paused, so nothing is used up. */
export function usableShields(held: number | null | undefined, inUse: boolean = shieldsInUse()): number {
  return inUse ? (held ?? 0) : 0;
}

/** The most shields a student can hold at once. */
export const MAX_STREAK_SHIELDS = 3;

/** Streak lengths that give a free shield (while under the maximum). */
export const SHIELD_REWARD_STREAKS = [7, 14, 21, 30];

/** Whole days strictly between two YYYY-MM-DD dates (0 when they are consecutive). */
export function missedDaysBetween(lastDate: string, today: string): number {
  const dayMs = 24 * 60 * 60 * 1000;
  const diff = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastDate}T00:00:00Z`)) / dayMs);
  return Math.max(diff - 1, 0);
}

/** The YYYY-MM-DD date one day after the given one. */
export function dayAfter(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export interface NextStreakInput {
  /** The last submission before today, or null if there is none. */
  last: { date: string; streak: number } | null;
  today: string;
  shields: number;
}

export interface NextStreakResult {
  streak: number;
  shieldsUsed: number;
}

/** Today's streak and the shields it uses, one shield per missed day. */
export function nextStreak({ last, today, shields }: NextStreakInput): NextStreakResult {
  if (!last || last.streak <= 0) return { streak: 1, shieldsUsed: 0 };
  const missed = missedDaysBetween(last.date, today);
  if (missed === 0) return { streak: last.streak + 1, shieldsUsed: 0 };
  if (shields >= missed) return { streak: last.streak + 1, shieldsUsed: missed };
  return { streak: 1, shieldsUsed: 0 };
}

/** Whether reaching this streak gives a free shield. */
export function earnsShield(streak: number, shields: number): boolean {
  return SHIELD_REWARD_STREAKS.includes(streak) && shields < MAX_STREAK_SHIELDS;
}

/**
 * How many shields a shop item gives (its reward value): at least one, and
 * no more than a student may hold, so an older, bigger pack still sells.
 */
export function shieldsInItem(rewardValue: string | null | undefined): number {
  const n = parseInt(rewardValue ?? "", 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, MAX_STREAK_SHIELDS) : 1;
}

/** Whether a student holding `shields` can take `adding` more without going over the most allowed. */
export function hasShieldRoom(shields: number, adding: number): boolean {
  return shields + adding <= MAX_STREAK_SHIELDS;
}

/** Whether a shop item's reward value is a whole number of shields a student could hold (1 to the most). */
export function isValidShieldPack(rewardValue: string | null | undefined): boolean {
  if (!rewardValue || !/^\d+$/.test(rewardValue.trim())) return false;
  const n = Number(rewardValue.trim());
  return n >= 1 && n <= MAX_STREAK_SHIELDS;
}
