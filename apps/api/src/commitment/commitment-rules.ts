import { AttendanceStatus } from "@halaqat/types";

import { addDays, daysBetween, weekdayOf, weekStartOf } from "../common/utils/mosque-day";

/** The statuses that count as having come: late is still there */
export const ATTENDED: readonly AttendanceStatus[] = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];

/** ATTENDED as an SQL list, for `status IN (...)` (constant enum values) */
export const ATTENDED_SQL = ATTENDED.map((status) => `'${status}'`).join(", ");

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

/** Days back to learn which weekdays a circle meets */
export const CIRCLE_DAYS_LOOKBACK = 28;

/** The longest run of rest days a teacher can mark at a time */
export const MAX_REST_DAYS = 60;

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

/** One version of the student's plan: valid from its first day until the day a newer one replaced it */
export interface PlanVersion {
  from: string;
  /** The day it was closed, or null while it is the plan now */
  until: string | null;
  studyDays: number[];
}

/** A day on the student's register, in the circle the student was in then */
export interface RegisterDay {
  day: string;
  circleId: string;
  /** The teacher recorded that register (closed it, or worked on it): an untouched one says nothing */
  settled: boolean;
}

/** A circle's rest range */
export interface CircleRestRange extends RestRange {
  circleId: string;
}

/** A student's whole record, for weeks gone by */
export interface CommitmentHistory {
  /** The mosque's today */
  today: string;
  /** Every version of the plan, the closed ones included */
  planVersions: PlanVersion[];
  /** Every session the student was on the register of (each circle fills its register with its students) */
  registerDays: RegisterDay[];
  /** Rest ranges of the circles in registerDays */
  restRanges: CircleRestRange[];
  excusedDays: string[];
  keptDays: string[];
}

/** The plan's study days on a day: the version valid then, or null with no plan */
export function studyDaysOn(versions: readonly PlanVersion[], day: string): number[] | null {
  const valid = versions.filter((v) => v.from <= day && (v.until === null || v.until > day));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => (b.from > a.from ? b : a)).studyDays;
}

/**
 * Weeks that ended with their goal kept, from the student's first week with
 * a mark. Not a streak: a week missed takes nothing away (reference study,
 * rule 5). A week gone by is judged by what really happened: its goal is the
 * sessions the student was on the register of (each circle fills its register
 * with its students, so a move to another circle needs nothing more), on the
 * study days of the plan version valid each day, less rest and excused days. A
 * goal day the teacher never recorded and the student didn't keep can't be
 * judged, so its week doesn't count yet. A day kept outside the plan (a
 * make-up session) still counts, as in the week running.
 */
export function countKeptWeeks(history: CommitmentHistory): number {
  const marked = [...history.keptDays, ...history.excusedDays].sort();
  if (marked.length === 0) return 0;
  const thisWeek = weekStartOf(history.today);
  const excused = new Set(history.excusedDays);
  const kept = new Set(history.keptDays);
  let count = 0;
  for (let weekStart = weekStartOf(marked[0]!); weekStart < thisWeek; weekStart = addDays(weekStart, 7)) {
    const weekEnd = addDays(weekStart, 6);
    const goalRegisters = history.registerDays
      .filter((r) => r.day >= weekStart && r.day <= weekEnd)
      .filter((r) => {
        // Each day by the plan valid that day (a plan changed mid-week judges only the days after)
        const studyDays = studyDaysOn(history.planVersions, r.day);
        return studyDays === null || studyDays.includes(weekdayOf(r.day));
      })
      .filter((r) => !excused.has(r.day))
      .filter((r) => !isRestDay(r.day, history.restRanges.filter((range) => range.circleId === r.circleId)));
    const goal = new Set(goalRegisters.map((r) => r.day));
    const recorded = new Set(goalRegisters.filter((r) => r.settled).map((r) => r.day));
    if ([...goal].some((day) => !recorded.has(day) && !kept.has(day))) continue;
    let done = 0;
    for (let i = 0; i < 7; i++) if (kept.has(addDays(weekStart, i))) done += 1;
    if (goal.size > 0 && done >= goal.size) count += 1;
  }
  return count;
}
