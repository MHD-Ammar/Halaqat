/**
 * Parent Access Service
 *
 * Staff make (or replace) a student's parent link and code, and write a note
 * for the parents. A parent opens the weekly report with the link and the
 * code from the student's card; their device is remembered after that.
 */

import {
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import * as bcrypt from "bcrypt";
import { EntityManager, Repository } from "typeorm";

import { OpenReportDto } from "./dto/parent-access.dto";
import { ParentAccess } from "./entities/parent-access.entity";
import {
  afterWrongCode,
  isLinkToken,
  isLocked,
  isRememberKeyValid,
  newLinkToken,
  newParentCode,
  rememberKey,
  whatsappNumber,
  parentWeekWord,
  ParentWeekWord,
} from "./parent-access-rules";
import { CommitmentService } from "../commitment/commitment.service";
import { dayInTimeZone, mosqueTimeZone, weekStartOf } from "../common/utils/mosque-day";
import { isUniqueViolation } from "../common/utils/unique-violation";
import { MemoryService } from "../memory/memory.service";
import { PlansService, PlanToday } from "../plans/plans.service";
import { assertCanReadStudent, SessionCaller } from "../sessions/session-access";
import { Student } from "../students/entities/student.entity";

const SALT_ROUNDS = 10;

/** What staff see about a student's parent link (the code is shown only when it's made) */
export interface ParentLinkInfo {
  token: string | null;
  createdAt: Date | null;
  teacherNote: string | null;
  /** The guardian's phone as wa.me wants it, when there is one */
  whatsapp: string | null;
}

export interface ParentReport {
  studentName: string;
  circleName: string | null;
  mosqueName: string;
  /** The week shown: from Saturday to today, in the mosque's time zone */
  weekStart: string;
  today: string;
  attendance: {
    thisWeek: { present: number; late: number; absent: number; excused: number };
    lastFourWeeks: { present: number; late: number; absent: number; excused: number };
  };
  /** Pages recited as new lessons with a passing grade */
  newPages: { thisWeek: number; lastFourWeeks: number };
  reviewedPages: { thisWeek: number };
  plan: PlanToday;
  teacherNote: string | null;
  noteUpdatedAt: Date | null;
  /** The week in a few words: days kept, one strength, one step */
  week: ParentWeekWord;
}

@Injectable()
export class ParentAccessService {
  constructor(
    @InjectRepository(ParentAccess)
    private readonly accessRepo: Repository<ParentAccess>,
    private readonly plans: PlansService,
    private readonly commitment: CommitmentService,
    private readonly memory: MemoryService,
    private readonly config: ConfigService,
  ) {}

  private get secret(): string {
    return this.config.getOrThrow<string>("JWT_SECRET");
  }

  /** A student's parent link for staff who may see the student. */
  async info(studentId: string, mosqueId: string, caller: SessionCaller): Promise<ParentLinkInfo> {
    const student = await assertCanReadStudent(this.accessRepo.manager, studentId, mosqueId, caller);
    const access = await this.accessRepo.findOne({ where: { studentId, mosqueId } });
    return {
      token: access?.token ?? null,
      createdAt: access?.createdAt ?? null,
      teacherNote: access?.teacherNote ?? null,
      whatsapp: whatsappNumber(student.guardianPhone),
    };
  }

  /**
   * Make a new link and code for a student (their teacher now, or an admin).
   * An old link stops working; the teacher's note carries over. The code is
   * in the answer only this once.
   */
  async issue(studentId: string, mosqueId: string, caller: SessionCaller): Promise<{ token: string; code: string }> {
    await assertCanReadStudent(this.accessRepo.manager, studentId, mosqueId, caller, { forWrite: true });
    try {
      return await this.accessRepo.manager.transaction((manager) => this.replace(manager, studentId, mosqueId));
    } catch (error) {
      if (isUniqueViolation(error, "parent_access", "student_id")) {
        // Two new links asked for at once: the first one stands
        throw new HttpException("A new link was just made; refresh the page", HttpStatus.CONFLICT);
      }
      throw error;
    }
  }

  /** Links and codes for students just added (the import's login cards), in the caller's transaction. */
  async issueForNew(manager: EntityManager, students: Pick<Student, "id" | "mosqueId">[]): Promise<Map<string, { token: string; code: string }>> {
    const codes = students.map(() => newParentCode());
    const hashes = await Promise.all(codes.map((c) => bcrypt.hash(c, SALT_ROUNDS)));
    const rows = students.map((s, i) =>
      manager.create(ParentAccess, { studentId: s.id, mosqueId: s.mosqueId, token: newLinkToken(), codeHash: hashes[i]! }),
    );
    await manager.save(ParentAccess, rows);
    return new Map(rows.map((r, i) => [r.studentId, { token: r.token, code: codes[i]! }]));
  }

  /** Stop a student's parent link (their teacher now, or an admin). */
  async revoke(studentId: string, mosqueId: string, caller: SessionCaller): Promise<void> {
    await assertCanReadStudent(this.accessRepo.manager, studentId, mosqueId, caller, { forWrite: true });
    const access = await this.accessRepo.findOne({ where: { studentId, mosqueId } });
    if (!access) throw new NotFoundException("This student has no parent link");
    await this.accessRepo.softRemove(access);
  }

  /** The teacher's note for the parents (their teacher now, or an admin). */
  async setNote(studentId: string, mosqueId: string, caller: SessionCaller, note: string | null | undefined): Promise<void> {
    await assertCanReadStudent(this.accessRepo.manager, studentId, mosqueId, caller, { forWrite: true });
    const access = await this.accessRepo.findOne({ where: { studentId, mosqueId } });
    if (!access) throw new NotFoundException("This student has no parent link");
    access.teacherNote = note || null;
    access.noteUpdatedAt = new Date();
    await this.accessRepo.save(access);
  }

  /**
   * A parent opens the report. With the right code (or a key their device
   * kept) they get the report and a key to keep; a few wrong codes in a row
   * lock the link for a while.
   */
  async open(dto: OpenReportDto, now = new Date()): Promise<{ report: ParentReport; remember: string }> {
    const access = isLinkToken(dto.token)
      ? await this.accessRepo.findOne({ where: { token: dto.token }, select: ["id", "studentId", "mosqueId", "wrongCodes", "lockedUntil", "codeHash", "teacherNote", "noteUpdatedAt"] })
      : null;
    if (!access) throw new NotFoundException("This link doesn't work any more; ask the teacher for a new one");

    // A device that entered the code keeps its key; it isn't renewed, so it
    // is asked for the code again after a while
    if (isRememberKeyValid(this.secret, access.id, dto.remember, now)) {
      return { report: await this.report(access), remember: dto.remember as string };
    }
    if (!dto.code) throw new UnauthorizedException("Enter the code from the student's card");
    // Each try is counted before the code is checked, so tries sent at once
    // can't get past the lock
    if (!(await this.countTry(access.id, now))) {
      throw new HttpException("Too many wrong codes; try again in a quarter of an hour", HttpStatus.TOO_MANY_REQUESTS);
    }
    if (!(await bcrypt.compare(dto.code, access.codeHash))) throw new UnauthorizedException("The code is not right");
    await this.accessRepo.update({ id: access.id }, { wrongCodes: 0, lockedUntil: null });
    return { report: await this.report(access), remember: rememberKey(this.secret, access.id, now) };
  }

  /**
   * Counts a code try under a row lock (a right code resets the count
   * afterwards). False when the link is locked, without counting.
   */
  private async countTry(accessId: string, now: Date): Promise<boolean> {
    return this.accessRepo.manager.transaction(async (manager) => {
      const row = await manager.findOne(ParentAccess, {
        where: { id: accessId },
        select: ["id", "wrongCodes", "lockedUntil"],
        lock: { mode: "pessimistic_write" },
      });
      if (!row || isLocked(row.lockedUntil, now)) return false;
      await manager.update(ParentAccess, { id: accessId }, afterWrongCode(row.wrongCodes, now));
      return true;
    });
  }

  private async replace(manager: EntityManager, studentId: string, mosqueId: string): Promise<{ token: string; code: string }> {
    const old = await manager.findOne(ParentAccess, { where: { studentId, mosqueId }, lock: { mode: "pessimistic_write" } });
    if (old) await manager.softRemove(old);
    // The note carries over, also from a link that was stopped before
    const lastNote =
      old ??
      (await manager.findOne(ParentAccess, {
        where: { studentId, mosqueId },
        withDeleted: true,
        order: { createdAt: "DESC" },
        select: ["id", "teacherNote", "noteUpdatedAt"],
      }));
    const code = newParentCode();
    const created = await manager.save(
      manager.create(ParentAccess, {
        studentId,
        mosqueId,
        token: newLinkToken(),
        codeHash: await bcrypt.hash(code, SALT_ROUNDS),
        teacherNote: lastNote?.teacherNote ?? null,
        noteUpdatedAt: lastNote?.noteUpdatedAt ?? null,
      }),
    );
    return { token: created.token, code };
  }

  /** The weekly report: attendance, pages, the plan and the teacher's note. */
  private async report(access: ParentAccess): Promise<ParentReport> {
    const manager = this.accessRepo.manager;
    const student = await manager.findOne(Student, {
      where: { id: access.studentId, mosqueId: access.mosqueId },
      relations: ["circle", "mosque"],
    });
    if (!student) throw new NotFoundException("This link doesn't work any more; ask the teacher for a new one");

    const timeZone = await mosqueTimeZone(manager, access.mosqueId);
    const today = dayInTimeZone(timeZone);
    const weekStart = weekStartOf(today);
    const fourWeeksStart = new Date(`${weekStart}T00:00:00Z`);
    fourWeeksStart.setUTCDate(fourWeeksStart.getUTCDate() - 21);
    const since = fourWeeksStart.toISOString().slice(0, 10);

    const attendanceRows: Array<{ date: string; status: string }> = await manager.query(
      `SELECT to_char(s.date, 'YYYY-MM-DD') AS date, a.status
       FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
       WHERE a.student_id = $1 AND a.mosque_id = $2 AND a.deleted_at IS NULL AND s.date >= $3 AND s.date <= $4`,
      [student.id, access.mosqueId, since, today],
    );
    const count = (rows: typeof attendanceRows) => ({
      present: rows.filter((r) => r.status === "PRESENT").length,
      late: rows.filter((r) => r.status === "LATE").length,
      absent: rows.filter((r) => r.status === "ABSENT").length,
      excused: rows.filter((r) => r.status === "EXCUSED").length,
    });

    const recited: Array<{ day: string; type: string; quality: string; page: number }> = await manager.query(
      `SELECT to_char(s.date, 'YYYY-MM-DD') AS day, r.type, r.quality, r.page_number AS page
       FROM recitation r JOIN session s ON s.id = r.session_id AND s.deleted_at IS NULL
       WHERE r.student_id = $1 AND r.mosque_id = $2 AND r.deleted_at IS NULL AND s.date >= $3 AND s.date <= $4`,
      [student.id, access.mosqueId, since, today],
    );
    const from = (rows: typeof recited, day: string) => rows.filter((r) => r.day >= day);
    const distinctPages = (rows: typeof recited) => new Set(rows.map((r) => r.page)).size;
    const learned = recited.filter((r) => r.type === "NEW_LESSON" && r.quality !== "POOR");
    const newThisWeek = distinctPages(from(learned, weekStart));
    const [week, map] = await Promise.all([this.commitment.weekOf(student.id, access.mosqueId), this.memory.mapFor(student.id)]);

    return {
      studentName: student.name,
      circleName: student.circle && !student.circle.deletedAt ? student.circle.name : null,
      mosqueName: student.mosque.name,
      weekStart,
      today,
      attendance: {
        thisWeek: count(attendanceRows.filter((r) => r.date >= weekStart)),
        lastFourWeeks: count(attendanceRows),
      },
      newPages: { thisWeek: newThisWeek, lastFourWeeks: distinctPages(learned) },
      reviewedPages: { thisWeek: distinctPages(from(recited.filter((r) => r.type === "REVIEW"), weekStart)) },
      plan: await this.plans.forOwnStudent(student.id, access.mosqueId),
      teacherNote: access.teacherNote,
      noteUpdatedAt: access.noteUpdatedAt,
      week: parentWeekWord({ juz: map.juz, newPagesThisWeek: newThisWeek, week, today }),
    };
  }
}

