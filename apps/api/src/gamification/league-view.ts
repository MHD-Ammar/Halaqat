/**
 * The weekly league's rules (reference study, rule 4 and part 5): what a
 * student sees of it, the daily cap on its points, and who moves up. Pure, so
 * they are unit-tested.
 */

/** How many places the league shows at the top */
export const LEAGUE_TOP = 3;

/**
 * The most league points one session day can bring: a long session on one day
 * doesn't outweigh coming through the week.
 */
export const LEAGUE_DAILY_CAP = 100;

/** Days a week waits after it ends before it settles, so a late Thursday or Friday session still counts */
export const LEAGUE_SETTLE_GRACE_DAYS = 1;

/** The league points a day's XP from recitations brings, under the daily cap. */
export function leagueDayPoints(dayXp: number): number {
  return Math.min(Math.max(dayXp, 0), LEAGUE_DAILY_CAP);
}

/**
 * How many places stand on the podium, from the week's points: places with
 * points, three at most. With three or fewer students with points, the last of
 * them stays off, so the podium never shows the bottom of those who took part
 * (a lone student with points stands there alone).
 */
export function podiumCount(sortedPoints: readonly number[]): number {
  const scorers = sortedPoints.filter((points) => points > 0).length;
  if (scorers > LEAGUE_TOP) return LEAGUE_TOP;
  return scorers > 1 ? scorers - 1 : scorers;
}

export interface LeagueView<T> {
  /** The podium, in order */
  top: Array<T & { rank: number }>;
  /** The student's own place, or null without points this week (no place, never the bottom) */
  me: (T & { rank: number }) | null;
}

/** The podium and the student's own place, from rows sorted best first. */
export function leagueView<T extends { id: string; weeklyXp: number }>(
  sorted: readonly T[],
  studentId: string,
): LeagueView<T> {
  const ranked = sorted.map((row, index) => ({ ...row, rank: index + 1 }));
  return {
    top: ranked.slice(0, podiumCount(sorted.map((row) => row.weeklyXp))),
    me: ranked.find((row) => row.id === studentId && row.weeklyXp > 0) ?? null,
  };
}

/**
 * How many places move up a league at the end of the week: never more than
 * the podium or the tier's slots, at most half of those with points (one when
 * a single student earned any), and none in the top league. Nobody moves down:
 * the bottom of the table is never shown, so nothing is taken from it.
 */
export function promotionCount(sortedPoints: readonly number[], promotionSlots: number, isTopLeague: boolean): number {
  const withPoints = sortedPoints.filter((points) => points > 0).length;
  if (isTopLeague || withPoints === 0) return 0;
  return Math.min(promotionSlots, podiumCount(sortedPoints), Math.max(1, Math.floor(withPoints / 2)));
}

/** What decides a place in the league, best first */
export interface Standing {
  points: number;
  /** Session days with recitations this week */
  days: number;
  /** The first session day (YYYY-MM-DD), or null with no recitation */
  firstDay: string | null;
  /** When that day's first recitation was saved (ms), or null */
  firstSavedAt: number | null;
  /** A stable last resort, such as the student's id */
  key: string;
}

/**
 * Sorts standings best first: points, then more session days, then who
 * recited first (the session day, then when it was saved). A student without
 * a recitation comes after those with one.
 */
export function compareStandings(a: Standing, b: Standing): number {
  return (
    b.points - a.points ||
    b.days - a.days ||
    (a.firstDay ?? "9999-12-31").localeCompare(b.firstDay ?? "9999-12-31") ||
    (a.firstSavedAt ?? Number.MAX_SAFE_INTEGER) - (b.firstSavedAt ?? Number.MAX_SAFE_INTEGER) ||
    a.key.localeCompare(b.key)
  );
}

export interface SettledPlace {
  result: "promoted" | "stayed";
  /** The place, kept only for those with points */
  finalRank: number | null;
  /** On the podium, so the tier's bonus is theirs */
  podium: boolean;
  /** Only those with points see the week's result */
  showResult: boolean;
}

/** How a league's week settles, for points sorted best first. */
export function settleTable(sortedPoints: readonly number[], promotionSlots: number, isTopLeague: boolean): SettledPlace[] {
  const promoted = promotionCount(sortedPoints, promotionSlots, isTopLeague);
  const podium = podiumCount(sortedPoints);
  return sortedPoints.map((points, index) => ({
    result: index < promoted ? "promoted" : "stayed",
    finalRank: points > 0 ? index + 1 : null,
    podium: index < podium,
    showResult: points > 0,
  }));
}
