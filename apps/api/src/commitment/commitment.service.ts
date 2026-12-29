import { AttendanceStatus } from "@halaqat/types";
import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { circleWeekdays, countComebacks, weekCommitment, WeekCommitment } from "./commitment-rules";
import { CircleRestDay } from "./entities/circle-rest-day.entity";
import { mosqueToday, weekStartOf } from "../common/utils/mosque-day";
import { MemorizationPlan } from "../plans/entities/memorization-plan.entity";
import { Student } from "../students/entities/student.entity";

export interface StudentWeek extends WeekCommitment {
  /** The mosque's today */
  today: string;
  /** Times the student came back after an absence, ever */
  comebacks: number;
  /** The student came back this week: worth a word of welcome */
  cameBackThisWeek: boolean;
}

const ATTENDED = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];
/** Days back to learn which weekdays a circle meets */
const CIRCLE_DAYS_LOOKBACK = 28;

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

    // This week's attendance and recitations, by the day of their session
    const marks: Array<{ day: string; status: AttendanceStatus | null; recited: boolean }> = await manager.query(
      `SELECT to_char(s.date, 'YYYY-MM-DD') AS day, a.status, false AS recited
         FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
        WHERE a.student_id = $1 AND a.mosque_id = $2 AND a.deleted_at IS NULL
          AND s.date BETWEEN $3::date AND $3::date + 6
       UNION ALL
       SELECT to_char(s.date, 'YYYY-MM-DD') AS day, NULL AS status, true AS recited
         FROM recitation r JOIN session s ON s.id = r.session_id AND s.deleted_at IS NULL
        WHERE r.student_id = $1 AND r.mosque_id = $2 AND r.deleted_at IS NULL
          AND s.date BETWEEN $3::date AND $3::date + 6`,
      [studentId, mosqueId, weekStart],
    );

    const week = weekCommitment({
      day: today,
      studyDays: plan?.studyDays ?? null,
      circleDays: circleWeekdays(circleDays.map((r) => r.day), today),
      restRanges,
      excusedDays: marks.filter((m) => m.status === AttendanceStatus.EXCUSED).map((m) => m.day),
      keptDays: marks.filter((m) => m.recited || (m.status !== null && ATTENDED.includes(m.status))).map((m) => m.day),
    });

    // Every attendance, oldest first; excused sessions and rest days are no absence
    const history: Array<{ day: string; status: AttendanceStatus }> = await manager.query(
      `SELECT to_char(s.date, 'YYYY-MM-DD') AS day, a.status
         FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
        WHERE a.student_id = $1 AND a.mosque_id = $2 AND a.deleted_at IS NULL
          AND a.status <> $3
          AND NOT EXISTS (
            SELECT 1 FROM circle_rest_day rd
             WHERE rd.circle_id = s.circle_id AND rd.deleted_at IS NULL
               AND s.date BETWEEN rd.start_date AND rd.end_date)
        ORDER BY s.date, s.created_at`,
      [studentId, mosqueId, AttendanceStatus.EXCUSED],
    );
    const comebacks = countComebacks(history.map((h) => ({ date: h.day, attended: ATTENDED.includes(h.status) })));

    return {
      ...week,
      today,
      comebacks: comebacks.count,
      cameBackThisWeek: comebacks.lastDate !== null && comebacks.lastDate >= week.weekStart,
    };
  }
}
