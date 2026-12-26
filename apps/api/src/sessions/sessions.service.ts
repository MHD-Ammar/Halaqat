/**
 * Sessions Service
 *
 * Business logic for managing daily sessions and attendance.
 * Features "Smart Initialization" - auto-creates attendance records for all students.
 */

import { AttendanceStatus, SessionStatus } from "@halaqat/types";
import { Injectable, ForbiddenException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { BulkAttendanceDto } from "./dto/bulk-attendance.dto";
import { Attendance } from "./entities/attendance.entity";
import { Session } from "./entities/session.entity";
import { CirclesService } from "../circles/circles.service";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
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
  constructor(
    @InjectRepository(Session)
    private sessionRepository: Repository<Session>,
    @InjectRepository(Attendance)
    private attendanceRepository: Repository<Attendance>,
    private studentsService: StudentsService,
    private circlesService: CirclesService,
    private pointsService: PointsService,
  ) {}

  /**
   * Find today's session for a circle (Read Only)
   * Returns null if no session exists.
   */
  async findTodaySession(circleId: string, mosqueId: string, teacherId?: string): Promise<Session | null> {
    await this.assertCircleAccess(circleId, mosqueId, teacherId);

    const today = this.getTodayDate();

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
   * Explicitly create today's session for a circle
   * - Creates session if not exists
   * - Populates attendance for all students
   */
  async createTodaySession(circleId: string, mosqueId: string, teacherId?: string): Promise<Session> {
    await this.assertCircleAccess(circleId, mosqueId, teacherId);

    const today = this.getTodayDate();

    // Find or create under a lock on (circle, day): two screens opening the
    // circle at the same moment get the same session, not one each.
    const sessionId = await this.sessionRepository.manager.transaction(async (manager) => {
      await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`session:${circleId}:${today}`]);
      const existing = await manager.findOne(Session, { where: { circleId, mosqueId, date: today }, select: ["id"] });
      if (existing) return existing.id;
      const created = await manager.save(
        manager.create(Session, { circleId, date: today, status: SessionStatus.OPEN, mosqueId }),
      );
      return created.id;
    });

    // Add the missing attendance rows, then load the session once like any
    // other (attendance, circle, recitations, points), so a screen that caches
    // this answer shows the whole day.
    const stub = await findInMosqueOrFail(this.sessionRepository, sessionId, mosqueId, "Session", { attendances: true });
    return this.syncSessionAttendance(stub, true);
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
    const missingStudents = students.filter(
      (s) => !existingStudentIds.has(s.id),
    );

    if (missingStudents.length > 0) {
      await this.attendanceRepository.manager.transaction(async (manager) => {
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
    // Verify session exists and get current state
    const session = await this.findOne(sessionId, mosqueId, teacherId);

    await this.attendanceRepository.manager.transaction(async (manager) => {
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
    });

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
  async closeSession(id: string, mosqueId: string, teacherId?: string): Promise<Session> {
    const session = await this.findOne(id, mosqueId, teacherId);
    session.status = SessionStatus.CLOSED;
    return this.sessionRepository.save(session);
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

  /**
   * Get today's date (normalized to midnight)
   */
  private getTodayDate(): Date {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
}
