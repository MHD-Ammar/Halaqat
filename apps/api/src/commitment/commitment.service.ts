import { AttendanceStatus } from "@halaqat/types";
import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import {
  ATTENDED,
  ATTENDED_SQL,
  CIRCLE_DAYS_LOOKBACK,
  circleWeekdays,
  countComebacks,
  countKeptWeeks,
  CircleRestRange,
  PlanVersion,
  RegisterDay,
  weekCommitment,
  WeekCommitment,
} from "./commitment-rules";
import { CircleRestDay } from "./entities/circle-rest-day.entity";
import { dayInTimeZone, mosqueTimeZone, mosqueToday, weekStartOf } from "../common/utils/mosque-day";
import { MemorizationPlan } from "../plans/entities/memorization-plan.entity";
import { recordedRowSql } from "../sessions/session-recorded";
import { Student } from "../students/entities/student.entity";

export interface StudentWeek extends WeekCommitment {
  /** The mosque's today */
  today: string;
  /** Times the student came back after an absence, ever */
  comebacks: number;
  /** The student came back this week: worth a word of welcome */
  cameBackThisWeek: boolean;
}

/** Runs the steps one after another and answers their results in order */
async function inTurn<T extends readonly (() => Promise<unknown>)[]>(steps: T): Promise<{ -readonly [K in keyof T]: Awaited<ReturnType<T[K]>> }> {
  const results: unknown[] = [];
  for (const step of steps) results.push(await step());
  return results as { -readonly [K in keyof T]: Awaited<ReturnType<T[K]>> };
}

/**
 * A student's week: the weekly goal, the days kept and their comebacks, all
 * worked out from attendance, recitations, the plan and the circle's rest
 * days. Nothing is stored, so a correction to any of them shows at once.
 */
@Injectable()
export class CommitmentService {
  constructor(
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
  ) {}

  /** The week of a student already checked to be the caller's (or in the caller's mosque). */
  async weekOf(studentId: string, mosqueId: string): Promise<StudentWeek> {
    const manager = this.studentRepo.manager;
    const student = await this.studentRepo.findOne({
      where: { id: studentId, mosqueId },
      select: ["id", "circleId", "mosqueId"],
      withDeleted: true,
    });
    if (!student) throw new NotFoundException("Student not found");

    const today = await mosqueToday(manager, mosqueId);
    const weekStart = weekStartOf(today);
    const plan = await manager.findOne(MemorizationPlan, { where: { studentId, mosqueId }, select: ["id", "studyDays"] });

    const restRanges = student.circleId
      ? await manager
          .createQueryBuilder(CircleRestDay, "r")
          .select(["r.startDate", "r.endDate"])
          .where("r.circle_id = :circleId AND r.mosque_id = :mosqueId", { circleId: student.circleId, mosqueId })
          .andWhere("r.end_date >= :weekStart AND r.start_date <= (:weekStart::date + 6)", { weekStart })
          .getMany()
      : [];

    // The weekdays the circle meets, from its sessions in the last four weeks and this one
    const circleDays: Array<{ day: string }> = student.circleId
      ? await manager.query(
          `SELECT DISTINCT to_char(s.date, 'YYYY-MM-DD') AS day FROM session s
           WHERE s.circle_id = $1 AND s.mosque_id = $2 AND s.deleted_at IS NULL
             AND s.date BETWEEN $3::date - ${CIRCLE_DAYS_LOOKBACK} AND $3::date + 6`,
          [student.circleId, mosqueId, weekStart],
        )
      : [];

    const week = weekCommitment({
      day: today,
      studyDays: plan?.studyDays ?? null,
      circleDays: circleWeekdays(circleDays.map((r) => r.day), today),
      restRanges,
      // This week's attendance and recitations, by the day of their session
      ...(await this.markedDays(studentId, mosqueId, { weekStart })),
    });

    const comebacks = await this.comebacksOf(studentId, mosqueId);

    return {
      ...week,
      today,
      comebacks: comebacks.count,
      cameBackThisWeek: comebacks.lastDate !== null && comebacks.lastDate >= week.weekStart,
    };
  }

  /**
   * The student's comebacks, from every attendance, oldest first; excused
   * sessions and rest days are no absence. With `recordedOnly`, only sessions
   * the teacher recorded or closed count: a register starts with everyone
   * present, so until then it says nothing about who came.
   */
  private async comebacksOf(studentId: string, mosqueId: string, recordedOnly = false) {
    // A recitation in a session shows its student came, whatever the register says
    const recited = `EXISTS (SELECT 1 FROM recitation rc WHERE rc.session_id = s.id AND rc.student_id = $1 AND rc.deleted_at IS NULL)`;
    const settled = recordedOnly ? `AND (${recordedRowSql("a")} OR ${recited})` : "";
    const history: Array<{ day: string; attended: boolean }> = await this.studentRepo.manager.query(
      `SELECT to_char(s.date, 'YYYY-MM-DD') AS day, (a.status IN (${ATTENDED_SQL}) OR ${recited}) AS attended
         FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
        WHERE a.student_id = $1 AND a.mosque_id = $2 AND a.deleted_at IS NULL
          AND (a.status <> $3 OR ${recited}) ${settled}
          AND NOT EXISTS (
            SELECT 1 FROM circle_rest_day rd
             WHERE rd.circle_id = s.circle_id AND rd.deleted_at IS NULL
               AND s.date BETWEEN rd.start_date AND rd.end_date)
        ORDER BY s.date, s.created_at`,
      [studentId, mosqueId, AttendanceStatus.EXCUSED],
    );
    return countComebacks(history.map((h) => ({ date: h.day, attended: h.attended })));
  }

  /**
   * Comebacks for the badge, which is never taken back: only from registers
   * the teacher recorded or closed.
   */
  async settledComebacks(studentId: string, mosqueId: string): Promise<number> {
    const student = await this.studentRepo.findOne({ where: { id: studentId, mosqueId }, select: ["id"], withDeleted: true });
    if (!student) throw new NotFoundException("Student not found");
    return (await this.comebacksOf(studentId, mosqueId, true)).count;
  }

  /**
   * The days a student kept (came, or recited) and the days excused, by the
   * day of their session: from `weekStart` for seven days, or the whole
   * record without it. The one place that says what a kept day is.
   */
  private async markedDays(
    studentId: string,
    mosqueId: string,
    range: { weekStart: string } | { recordedOnly: true },
  ): Promise<{ keptDays: string[]; excusedDays: string[] }> {
    const inWeek = "weekStart" in range ? "AND s.date BETWEEN $3::date AND $3::date + 6" : "";
    // For a badge, attendance counts only from registers it may read
    const settled = "recordedOnly" in range ? `AND ${recordedRowSql("a")}` : "";
    const marks: Array<{ day: string; status: AttendanceStatus | null; recited: boolean }> = await this.studentRepo.manager.query(
      `SELECT to_char(s.date, 'YYYY-MM-DD') AS day, a.status, false AS recited
         FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
        WHERE a.student_id = $1 AND a.mosque_id = $2 AND a.deleted_at IS NULL ${inWeek} ${settled}
       UNION ALL
       SELECT to_char(s.date, 'YYYY-MM-DD') AS day, NULL AS status, true AS recited
         FROM recitation r JOIN session s ON s.id = r.session_id AND s.deleted_at IS NULL
        WHERE r.student_id = $1 AND r.mosque_id = $2 AND r.deleted_at IS NULL ${inWeek}`,
      "weekStart" in range ? [studentId, mosqueId, range.weekStart] : [studentId, mosqueId],
    );
    return {
      excusedDays: marks.filter((m) => m.status === AttendanceStatus.EXCUSED).map((m) => m.day),
      keptDays: marks.filter((m) => m.recited || (m.status !== null && ATTENDED.includes(m.status))).map((m) => m.day),
    };
  }

  /**
   * Weeks gone by that the student kept in full, from their whole record (for
   * the four-weeks badge). Each week is judged as it stood then: each day by
   * the plan version valid that day and the circle the student was on the
   * register of, from registers the teacher recorded or closed.
   */
  async keptWeeks(studentId: string, mosqueId: string): Promise<number> {
    const manager = this.studentRepo.manager;
    const student = await this.studentRepo.findOne({ where: { id: studentId, mosqueId }, select: ["id"], withDeleted: true });
    if (!student) throw new NotFoundException("Student not found");
    // An unknown zone counts as UTC, as everywhere ("a bad setting never stops the app")
    const timeZone = await mosqueTimeZone(manager, mosqueId);
    // Today by the same zone the plan days are cut with
    const today = dayInTimeZone(timeZone);
    // One query after another, on one connection at a time: a badge check
    // runs this in the background and must leave the pool to the screens
    const [plans, register, restRanges, marks] = await inTurn([
      // Every plan version: a change closes the old row (deleted_at)
      () => manager.query(
        `SELECT to_char(p.created_at AT TIME ZONE 'UTC' AT TIME ZONE $3, 'YYYY-MM-DD') AS "from",
                to_char(p.deleted_at AT TIME ZONE 'UTC' AT TIME ZONE $3, 'YYYY-MM-DD') AS "until",
                p.study_days AS "studyDays"
           FROM memorization_plan p WHERE p.student_id = $1 AND p.mosque_id = $2`,
        [studentId, mosqueId, timeZone],
      ),
      // Each circle fills its register with its students, so these are the
      // sessions of the circles the student was in at the time, and whether each was recorded
      () => manager.query(
        `SELECT DISTINCT to_char(s.date, 'YYYY-MM-DD') AS day, s.circle_id AS "circleId",
                ${recordedRowSql("a")} AS settled
           FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
          WHERE a.student_id = $1 AND a.mosque_id = $2 AND a.deleted_at IS NULL`,
        [studentId, mosqueId],
      ),
      () => manager.query(
        `SELECT to_char(r.start_date, 'YYYY-MM-DD') AS "startDate", to_char(r.end_date, 'YYYY-MM-DD') AS "endDate",
                r.circle_id AS "circleId"
           FROM circle_rest_day r
          WHERE r.mosque_id = $2 AND r.deleted_at IS NULL AND r.circle_id IN (
            SELECT s.circle_id FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
             WHERE a.student_id = $1 AND a.mosque_id = $2 AND a.deleted_at IS NULL)`,
        [studentId, mosqueId],
      ),
      () => this.markedDays(studentId, mosqueId, { recordedOnly: true }),
    ] as const);
    return countKeptWeeks({
      today,
      planVersions: plans as PlanVersion[],
      registerDays: register as RegisterDay[],
      restRanges: restRanges as CircleRestRange[],
      ...marks,
    });
  }

}
