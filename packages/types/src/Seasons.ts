/**
 * Seasons (ADR 0003): 8 weeks of the mosque's Saturday weeks, with an ending
 * shown for a week after. The API and the screens share these limits.
 */
export const SEASON = {
  /** How long a season lasts, in weeks (Saturday to Friday) */
  weeks: 8,
  /** How many days after a season ends its ending shows on the student's home */
  endingDays: 7,
  /** The longest name */
  nameMax: 80,
  /** The longest story */
  storyMax: 500,
  /** How far ahead a season can start, in days */
  startsWithinDays: 365,
} as const;

/** A season as everyone sees it */
export interface SeasonView {
  id: string;
  name: string;
  story: string | null;
  /** The Saturday it starts (the mosque's date) */
  startsOn: string;
  /** The Friday it ends */
  endsOn: string;
}

/** What one student did in a season's days, from the record */
export interface SeasonTally {
  /** League points, each day capped as in the weekly league */
  points: number;
  /** Days attended */
  days: number;
  /** Pages recited (a page recited twice on one day counts once) */
  pages: number;
  /** Badges earned */
  badges: number;
}

export type SeasonWithTally = SeasonView & { mine: SeasonTally };

/** The student's seasons: the one running, its ending, the next and the archive */
export interface StudentSeasons {
  today: string;
  /** The season running now, with the week it's in (1 to 8) */
  current: (SeasonWithTally & { week: number }) | null;
  /** A season that ended within the last week, shown as its ending */
  ending: SeasonWithTally | null;
  /** The next season, when one is set */
  next: SeasonView | null;
  /** Ended seasons the student took part in, the newest first */
  archive: SeasonWithTally[];
}

/** Staff's list of the mosque's seasons */
export interface MosqueSeasons {
  today: string;
  seasons: SeasonView[];
}

/** Where a season stands on a day */
export function seasonState(startsOn: string, endsOn: string, day: string): "upcoming" | "running" | "ended" {
  if (day < startsOn) return "upcoming";
  return day <= endsOn ? "running" : "ended";
}

/** Whether two seasons, by the Saturdays they start, share a day */
export function seasonsOverlap(aStartsOn: string, bStartsOn: string): boolean {
  return aStartsOn <= seasonEndOf(bStartsOn) && bStartsOn <= seasonEndOf(aStartsOn);
}

/** The last day of a season that starts on a Saturday */
export function seasonEndOf(startsOn: string): string {
  const [year, month, day] = startsOn.split("-").map(Number) as [number, number, number];
  const end = new Date(Date.UTC(year, month - 1, day + SEASON.weeks * 7 - 1));
  return end.toISOString().slice(0, 10);
}
