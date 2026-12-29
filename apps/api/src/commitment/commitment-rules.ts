import { addDays, daysBetween, weekdayOf, weekStartOf } from "../common/utils/mosque-day";

/**
 * The weekly commitment (ADR 0002, reference study part 4): no streak that
 * breaks. A week runs from Saturday to Friday and starts fresh each Saturday.
 * Its goal is the days the circle meets that are also the student's study days
 * (their plan's days, when they have a plan), less the circle's rest days and
 * days they were excused; a day counts as kept when they attended or recited.
 * "Comebacks" count each return after an absence.
 *
 * Days are "YYYY-MM-DD" strings in the mosque's time zone.
 */

/** A rest day range the teacher declared for the circle (both ends included) */
export interface RestRange {
  startDate: string;
  endDate: string;
}

export interface WeekInput {
  /** Any day in the week, usually the mosque's today */
  day: string;
  /** Weekdays (0 = Sunday … 6 = Saturday) of the student's plan, or null with no plan */
  studyDays: number[] | null;
  /** Weekdays the circle usually meets (from its recent sessions); empty for a new circle */
  circleDays: number[];
  restRanges: RestRange[];
  /** Days the student was excused */
  excusedDays: string[];
  /** Days the student attended (present or late) or recited */
  keptDays: string[];
}

export interface WeekDay {
  date: string;
  /** A day of the goal */
  planned: boolean;
  /** A rest day the teacher declared */
  rest: boolean;
  /** The student attended or recited */
  kept: boolean;
}

export interface WeekCommitment {
  weekStart: string;
  weekEnd: string;
  /** Days in the goal (0 when the whole week is rest, or nothing is planned) */
  goal: number;
  /** Kept days counted toward the goal, never more than the goal */
  done: number;
  days: WeekDay[];
}

/**
 * The weekdays that make the goal: the plan's study days on which the circle
 * meets, since a day is kept only in a session. With no plan, the circle's
 * days; for a circle with no sessions yet, the plan's days.
 */
export function goalWeekdays(studyDays: number[] | null, circleDays: number[]): Set<number> {
  if (circleDays.length === 0) return new Set(studyDays ?? []);
  if (!studyDays) return new Set(circleDays);
  return new Set(studyDays.filter((d) => circleDays.includes(d)));
}

/**
 * The weekdays a circle meets, from the days of its recent sessions. A weekday
 * counts when the circle met on it in two weeks or more, or met on it once in
 * the last week (it may be a new meeting day, or the circle is new). So a
 * one-off make-up session stops counting once its weekday comes round again
 * with no session, and doesn't add a goal day for a month.
 */
export function circleWeekdays(sessionDays: readonly string[], today: string): number[] {
  const datesByDay = new Map<number, string[]>();
  for (const day of new Set(sessionDays)) {
    const dow = weekdayOf(day);
    datesByDay.set(dow, [...(datesByDay.get(dow) ?? []), day]);
  }
  return [...datesByDay.entries()]
    .filter(([, dates]) => dates.length >= 2 || daysBetween(dates[0]!, today) <= 7)
    .map(([dow]) => dow)
    .sort((a, b) => a - b);
}

/** Whether a day falls in one of the rest ranges. */
export function isRestDay(day: string, ranges: RestRange[]): boolean {
  return ranges.some((r) => r.startDate <= day && day <= r.endDate);
}

/** The week's goal and how much of it is kept. */
export function weekCommitment(input: WeekInput): WeekCommitment {
  const weekStart = weekStartOf(input.day);
  const meets = goalWeekdays(input.studyDays, input.circleDays);
  const excused = new Set(input.excusedDays);
  const kept = new Set(input.keptDays);

  const days: WeekDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    const rest = isRestDay(date, input.restRanges);
    return { date, rest, planned: meets.has(weekdayOf(date)) && !rest && !excused.has(date), kept: kept.has(date) };
  });

  const goal = days.filter((d) => d.planned).length;
  // A day kept outside the plan (a make-up session) still counts toward the goal
  const done = Math.min(goal, days.filter((d) => d.kept).length);
  return { weekStart, weekEnd: addDays(weekStart, 6), goal, done, days };
}

/** One attendance of the student, oldest first */
export interface AttendanceMark {
  date: string;
  attended: boolean;
}

export interface Comebacks {
  /** Times the student came back after one absence or more */
  count: number;
  /** The day of the latest comeback, or null */
  lastDate: string | null;
}

/**
 * Counts the student's returns: each time they attend after missing one
 * session or more. Excused sessions and sessions on rest days should be left
 * out by the caller, since they are not absences.
 */
export function countComebacks(marks: AttendanceMark[]): Comebacks {
  let count = 0;
  let lastDate: string | null = null;
  let missed = false;
  for (const mark of marks) {
    if (!mark.attended) {
      missed = true;
    } else if (missed) {
      count += 1;
      lastDate = mark.date;
      missed = false;
    }
  }
  return { count, lastDate };
}
