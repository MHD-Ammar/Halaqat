/**
 * Sessions Service
 *
 * Business logic for managing daily sessions and attendance.
 * Features "Smart Initialization" - auto-creates attendance records for all students.
 */

import { AttendanceStatus, SessionStatus } from "@halaqat/types";
import { Logger, Injectable, ForbiddenException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Not, Repository } from "typeorm";

import { BulkAttendanceDto } from "./dto/bulk-attendance.dto";
import { Attendance } from "./entities/attendance.entity";
import { Session } from "./entities/session.entity";
import { markRowsRecorded } from "./session-recorded";
import { CirclesService } from "../circles/circles.service";
import { databaseDetail, stackWithCauses } from "../common/utils/error-log";
import {
  localDayOf,
  localMidnightOf,
  mosqueMidnight,
  mosqueTimeZone,
  mosqueToday,
  sessionWeekIsOver,
  weekStartOf,
} from "../common/utils/mosque-day";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { AchievementService } from "../gamification/achievement.service";
import { AchievementCriteriaType } from "../gamification/entities/achievement.entity";
import { PointsService } from "../points/points.service";
import { StudentsService } from "../students/students.service";

// Map statuses to their corresponding point rule keys
const STATUS_TO_RULE_KEY: Record<AttendanceStatus, string> = {
  [AttendanceStatus.PRESENT]: "ATTENDANCE_ON_TIME",
  [AttendanceStatus.LATE]: "ATTENDANCE_LATE",
  [AttendanceStatus.ABSENT]: "ATTENDANCE_ABSENT",
  [AttendanceStatus.EXCUSED]: "ATTENDANCE_EXCUSED",
};

@Injectable()
export class SessionsService {
  private readonly logger = new Logger(SessionsService.name);

  constructor(
    @InjectRepository(Session)
    private sessionRepository: Repository<Session>,
    @InjectRepository(Attendance)
    private attendanceRepository: Repository<Attendance>,
    private studentsService: StudentsService,
    private circlesService: CirclesService,
    private pointsService: PointsService,
    private achievementService: AchievementService,
  ) {}

  /**
   * Find today's session for a circle (Read Only)
   * Returns null if no session exists.
   */
  async findTodaySession(circleId: string, mosqueId: string, teacherId?: string): Promise<Session | null> {
    await this.assertCircleAccess(circleId, mosqueId, teacherId);

    const today = await mosqueMidnight(this.sessionRepository.manager, mosqueId);

    const session = await this.sessionRepository.findOne({
      where: {
        circleId,
        mosqueId,
        date: today,
      },
      relations: [
        "attendances",
        "attendances.student",
        "circle",
        "recitations",
        "pointTransactions",
      ],
    });

    if (session) {
      // Ensure all students have attendance records (auto-sync)
      return this.syncSessionAttendance(session, false);
    }

    return session;
  }

  /**
   * The circle's latest register of the past week (before today) with rows
   * nobody saved: the teacher forgot to confirm that day and can still do it,
   * so the day counts. A closed register is left out (a row its close didn't
   * save was left unsaved on purpose), and so are a rest day, students no
   * longer in this circle (a moved student is another teacher's now) and the
   * registers in `skip` (days the teacher skipped), and a student who joined
   * later. Only the circle's teacher now is asked: they answer for its days,
   * as for its whole register (one who took the circle this week answers for
   * its last days too, as on its history).
   */
  async findPreviousUnsaved(
    circleId: string,
    mosqueId: string,
    skip: readonly string[],
    teacherId?: string,
  ): Promise<{ id: string; date: string; students: { id: string; name: string; recited: boolean }[] } | null> {
    await this.assertCircleAccess(circleId, mosqueId, teacherId);
    const manager = this.sessionRepository.manager;
    const [today, timeZone] = await Promise.all([mosqueToday(manager, mosqueId), mosqueTimeZone(manager, mosqueId)]);
    const rows: { id: string; date: string; student_id: string; name: string; recited: boolean }[] =
      await this.sessionRepository.query(
      `WITH unsaved AS (
         SELECT s.id, s.date, s.created_at, a.student_id, st.name
           FROM session s
           JOIN attendance a ON a.session_id = s.id AND a.deleted_at IS NULL AND a.recorded_at IS NULL
           JOIN student st ON st.id = a.student_id AND st.deleted_at IS NULL AND st.circle_id = $1
          WHERE s.circle_id = $1 AND s.mosque_id = $2 AND s.deleted_at IS NULL AND s.status <> $4
            AND s.date < $3::date AND s.date >= $3::date - 7 AND NOT (s.id = ANY($5::uuid[]))
            -- (created_at is the column default now(), right while connections
            -- run in UTC, as utc-clock.ts sets them)
            -- a row added after that day, or after the teacher last saved the
            -- register that day, is a student who joined later: they weren't
            -- there (a save made later, like this card's, doesn't move the line)
            AND a.created_at < ((s.date + 1)::timestamp AT TIME ZONE $6) AT TIME ZONE 'UTC'
            AND a.created_at <= COALESCE(s.day_saved_at, 'infinity')
            AND NOT EXISTS (
              SELECT 1 FROM circle_rest_day rd
               WHERE rd.circle_id = s.circle_id AND rd.deleted_at IS NULL
                 AND s.date BETWEEN rd.start_date AND rd.end_date))
       SELECT u.id, to_char(u.date, 'YYYY-MM-DD') AS date, u.student_id, u.name,
              EXISTS (SELECT 1 FROM recitation rc
                       WHERE rc.session_id = u.id AND rc.student_id = u.student_id AND rc.deleted_at IS NULL) AS recited
         FROM unsaved u
        WHERE u.id = (SELECT id FROM unsaved ORDER BY date DESC, created_at DESC LIMIT 1)
        ORDER BY u.name, u.student_id`,
      [circleId, mosqueId, today, SessionStatus.CLOSED, [...skip], timeZone],
    );
    if (rows.length === 0) return null;
    // A student who recited that day came: the card shows them present
    return {
      id: rows[0]!.id,
      date: rows[0]!.date,
      students: rows.map((r) => ({ id: r.student_id, name: r.name, recited: r.recited })),
    };
  }

  /**
   * Explicitly create today's session for a circle
   * - Creates session if not exists
   * - Populates attendance for all students
   */
  async createTodaySession(circleId: string, mosqueId: string, teacherId?: string): Promise<Session> {
    await this.assertCircleAccess(circleId, mosqueId, teacherId);

    const today = await mosqueMidnight(this.sessionRepository.manager, mosqueId);

    // Find or create under a lock on (circle, day): two screens opening the
    // circle at the same moment get the same session, not one each.
    const { sessionId, isNew } = await this.sessionRepository.manager.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`session:${circleId}:${today.toDateString()}`]);
      const existing = await manager.findOne(Session, { where: { circleId, mosqueId, date: today }, select: ["id"] });
      if (existing) return { sessionId: existing.id, isNew: false };
      const created = await manager.save(
        manager.create(Session, { circleId, date: today, status: SessionStatus.OPEN, mosqueId }),
      );
      return { sessionId: created.id, isNew: true };
    });

    // Add the missing attendance rows, then load the session once like any
    // other (attendance, circle, recitations, points), so a screen that caches
    // this answer shows the whole day.
    const stub = await findInMosqueOrFail(this.sessionRepository, sessionId, mosqueId, "Session", { attendances: true });
    const session = await this.syncSessionAttendance(stub, true);
    // The circle's first session of a new week: the week that just ended can
    // complete four kept weeks (comebacks change only when a register is saved)
    // (the session is saved already: a failure here only logs; if this request
    // fails before here, the student's achievements page checks again)
    try {
      if (isNew && (await this.firstSessionOfWeek(session.id, circleId, mosqueId, today))) {
        this.achievementService.unlockAfterRecord(
          (session.attendances ?? []).map((a) => a.studentId),
          [AchievementCriteriaType.COMMITMENT_WEEKS],
        );
      }
    } catch (error) {
      this.logger.error(`Checking badges for the new session of ${circleId} failed${databaseDetail(error)}`, stackWithCauses(error));
    }
    return session;
  }

  /**
   * Helper to ensure all students in the circle have attendance records for the session.
   * Returns the fully loaded session: reloaded when rows were added or when
   * `reload` is set (the caller passed only the attendances).
   */
  private async syncSessionAttendance(session: Session, reload: boolean): Promise<Session> {
    // Fetch all active students in this circle
    const students = await this.studentsService.findByCircle(session.circleId, session.mosqueId);

    // Filter students who don't have attendance records yet for this session
    const existingStudentIds = new Set(
      session.attendances?.map((a) => a.studentId) || [],
    );
    // A closed register takes no new rows: a student who joined after the
    // teacher closed it wasn't on it, and a closed session counts as saved
    // (checked again under a lock below, in case a close lands meanwhile; the
    // e2e check covers this guard, not the race)
    const missingStudents =
      session.status === SessionStatus.CLOSED ? [] : students.filter((s) => !existingStudentIds.has(s.id));

    if (missingStudents.length > 0) {
      await this.attendanceRepository.manager.transaction(async (manager) => {
        // Holds a close back until the rows are in (a close that came first wins:
        // the register is closed and takes nothing)
        const open: unknown[] = await manager.query(
          `SELECT 1 FROM "session" WHERE "id" = $1 AND "status" <> $2 AND "deleted_at" IS NULL FOR SHARE`,
          [session.id, SessionStatus.CLOSED],
        );
        if (open.length === 0) return;
        // Two screens can open today's session at the same moment: insert what
        // is missing, skip rows the other one already added, and give the
        // on-time points only for rows this call really created, together.
        const result = await manager
          .createQueryBuilder()
          .insert()
          .into(Attendance)
          .values(
            missingStudents.map((student) => ({
              sessionId: session.id,
              studentId: student.id,
              mosqueId: session.mosqueId,
              status: AttendanceStatus.PRESENT, // Default to PRESENT
            })),
          )
          .orIgnore()
          .returning(["studentId"])
          .execute();
        const newIds: string[] = (result.raw as Array<{ student_id: string }>).map((r) => r.student_id);

        await this.pointsService.calculateAndAwardPointsBulk(
          session.mosqueId,
          session.id,
          newIds.map((studentId) => ({ studentId, ruleKey: "ATTENDANCE_ON_TIME" })),
          manager,
        );
      });
    }

    const full = missingStudents.length > 0 || reload ? await this.findOne(session.id, session.mosqueId) : session;
    return this.forRegister(full);
  }

  /**
   * The session as today's register shows it: a removed (soft-deleted)
   * student's row stays in the database and the history, but has no student
   * to show, so it is left out of the answer. Every answer the register
   * screen caches goes through here. Only for answers: never save the result.
   */
  private forRegister(session: Session): Session {
    session.attendances = (session.attendances ?? []).filter((a) => a.student);
    return session;
  }

  /**
   * Get a session by ID with attendance records
   */
  async findOne(id: string, mosqueId: string, teacherId?: string): Promise<Session> {
    const session = await findInMosqueOrFail(this.sessionRepository, id, mosqueId, "Session", {
      attendances: { student: true },
      circle: true,
      recitations: true,
      pointTransactions: true,
    });

    if (teacherId && session.circle?.teacherId !== teacherId) {
      throw new ForbiddenException("You do not have permission to view or manage this session");
    }

    return session;
  }

  /**
   * Bulk update attendance records for a session
   */
  async updateBulkAttendance(
    sessionId: string,
    mosqueId: string,
    bulkDto: BulkAttendanceDto,
    teacherId?: string,
  ): Promise<Session> {
    // Verify session exists and get current state. A closed register can still
    // be corrected by its teacher: the correction is their record too. A
    // student marked absent although they recited is taken as it comes: the
    // badges count the recitation as attendance whatever the row says.
    const session = await this.findOne(sessionId, mosqueId, teacherId);
    // Nothing to save or confirm: the register stays as it is
    if (bulkDto.updates.length === 0 && (bulkDto.confirmed ?? []).length === 0) return this.forRegister(session);
    // Read before the transaction, which holds its own connection
    const timeZone = await mosqueTimeZone(this.sessionRepository.manager, session.mosqueId);

    const settled = await this.attendanceRepository.manager.transaction(async (manager) => {
      // The session row first, as a close and a register load take it: the
      // same order everywhere (session, then attendance), so two of them
      // never wait on each other
      await manager.query(`SELECT 1 FROM "session" WHERE "id" = $1 FOR UPDATE`, [session.id]);
      // Lock this session's attendance and compare with what is saved now, so
      // two teachers saving at once can't both take back the same points.
      const current = await manager.find(Attendance, {
        where: { sessionId: session.id },
        lock: { mode: "pessimistic_write" },
      });
      const attendanceMap = new Map(current.map((a) => [a.studentId, a]));

      const bulkAwards: Array<{ studentId: string; ruleKey: string; reason?: string; multiplier?: number }> = [];
      const changed: Attendance[] = [];

      for (const update of bulkDto.updates) {
        const currentRecord = attendanceMap.get(update.studentId);
        // Only act when the status really changes
        if (!currentRecord || currentRecord.status === update.status) continue;
        const studentId = update.studentId;

        // 1. Take back the points of the old status
        const oldRuleKey = STATUS_TO_RULE_KEY[currentRecord.status];
        if (oldRuleKey) {
          bulkAwards.push({
            studentId,
            ruleKey: oldRuleKey,
            reason: `Correction: Changed from ${currentRecord.status} to ${update.status}`,
            multiplier: -1,
          });
        }

        // 2. Give the points of the new status
        const newRuleKey = STATUS_TO_RULE_KEY[update.status];
        if (newRuleKey) {
          bulkAwards.push({ studentId, ruleKey: newRuleKey });
        }

        currentRecord.status = update.status;
        changed.push(currentRecord);
      }

      if (changed.length > 0) {
        await manager.save(changed);
      }
      await this.pointsService.calculateAndAwardPointsBulk(session.mosqueId, sessionId, bulkAwards, manager);
      // The rows the teacher saved: every row they marked (even with the status it
      // already had, as another device may have saved it first), and those
      // confirmed as they stand
      const fresh = await markRowsRecorded(
        manager,
        sessionId,
        [...bulkDto.updates.map((u) => u.studentId), ...(bulkDto.confirmed ?? [])],
        timeZone,
        teacherId !== undefined,
      );
      return changed.length > 0 || fresh > 0;
    });
    // Coming back, or a week kept in full, can earn a badge: the register is
    // recorded now, so everyone on it is checked (unless the save changed nothing:
    // a check lost to a restart is made again on the student's achievements page)
    if (settled) await this.unlockBadges(sessionId, mosqueId);

    // Return the updated session as the register shows it (the screen caches it)
    return this.forRegister(await this.findOne(sessionId, mosqueId, teacherId));
  }

  /**
   * Get session history for a circle
   */
  async getSessionHistory(
    circleId: string,
    mosqueId: string,
    page: number = 1,
    limit: number = 30,
    teacherId?: string,
  ): Promise<{ data: Session[]; meta: { total: number; page: number; lastPage: number; limit: number } }> {
    await this.assertCircleAccess(circleId, mosqueId, teacherId);

    const skip = (page - 1) * limit;

    const [data, total] = await this.sessionRepository.findAndCount({
      where: { circleId, mosqueId },
      relations: ["attendances", "attendances.student"],
      order: { date: "DESC" },
      skip,
      take: limit,
    });

    return {
      data,
      meta: {
        total,
        page,
        lastPage: Math.ceil(total / limit),
        limit,
      },
    };
  }

  /**
   * Close a session (mark as CLOSED)
   */
  async closeSession(id: string, mosqueId: string, confirmed: readonly string[], teacherId?: string): Promise<Session> {
    const session = await this.findOne(id, mosqueId, teacherId);
    // Only the status: saving the whole loaded row could write back older fields.
    // Closing saves the rows the teacher's screen showed, as they stand; a row
    // added meanwhile (a student who just joined) stays unsaved. Closing again
    // changes nothing unless rows are confirmed.
    // Read before the transaction, which holds its own connection
    const timeZone = await mosqueTimeZone(this.sessionRepository.manager, session.mosqueId);
    const changed = await this.sessionRepository.manager.transaction(async (manager) => {
      // The session row first, as a save and a register load take it
      await manager.query(`SELECT 1 FROM "session" WHERE "id" = $1 FOR UPDATE`, [session.id]);
      const closed = await manager.update(
        Session,
        { id: session.id, mosqueId, status: Not(SessionStatus.CLOSED) },
        { status: SessionStatus.CLOSED },
      );
      const fresh = await markRowsRecorded(manager, session.id, confirmed, timeZone, teacherId !== undefined);
      return (closed.affected ?? 0) > 0 || fresh > 0;
    });
    // The register is settled now: a comeback, or a week kept, can earn a badge
    if (changed) await this.unlockBadges(id, mosqueId);
    return this.forRegister(await this.findOne(id, mosqueId, teacherId));
  }

  /** Whether this session (on `date`) is the circle's first in its week */
  private async firstSessionOfWeek(sessionId: string, circleId: string, mosqueId: string, date: Date): Promise<boolean> {
    const week = localMidnightOf(weekStartOf(localDayOf(date)));
    const earlier = await this.sessionRepository
      .createQueryBuilder("s")
      .where("s.circle_id = :circleId AND s.mosque_id = :mosqueId AND s.id <> :sessionId", { circleId, mosqueId, sessionId })
      .andWhere("s.date >= :week", { week })
      .getCount();
    return earlier === 0;
  }

  /**
   * After a register is saved or closed: a comeback can earn a badge, and a
   * register of a week already over can complete that week. The check runs in
   * the background; a failure here only logs, since the record is saved.
   */
  private async unlockBadges(sessionId: string, mosqueId: string): Promise<void> {
    try {
      const pastWeek = await sessionWeekIsOver(this.sessionRepository.manager, sessionId, mosqueId);
      const register = await this.attendanceRepository.find({ where: { sessionId }, select: ["studentId"] });
      this.achievementService.unlockAfterRecord(
        register.map((a) => a.studentId),
        pastWeek
          ? [AchievementCriteriaType.COMEBACKS, AchievementCriteriaType.COMMITMENT_WEEKS]
          : [AchievementCriteriaType.COMEBACKS],
      );
    } catch (error) {
      this.logger.error(`Checking badges after the register of ${sessionId} failed${databaseDetail(error)}`, stackWithCauses(error));
    }
  }

  /**
   * The circle must be in the caller's mosque; a teacher must also own it.
   */
  private async assertCircleAccess(
    circleId: string,
    mosqueId: string,
    teacherId?: string,
  ): Promise<void> {
    await this.circlesService.assertInMosque(circleId, mosqueId);
    if (teacherId) {
      const isOwner = await this.circlesService.validateCircleOwnership(circleId, teacherId);
      if (!isOwner) throw new ForbiddenException("You do not have access to this circle");
    }
  }
}
