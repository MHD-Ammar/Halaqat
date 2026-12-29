/**
 * Plans Service
 *
 * A student's memorization plan, and what it says for today: the next lesson,
 * worked out from the student's recitations, and the review that is due, the
 * weakest memorized pages by how well they are held (page_memory).
 */

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";

import { SavePlanDto } from "./dto/save-plan.dto";
import { MemorizationPlan, PlanDirection } from "./entities/memorization-plan.entity";
import {
  FIRST_PAGE,
  isStudyDay,
  LAST_PAGE,
  memorizedPages,
  NextLesson,
  nextLesson,
  planProgress,
  RecitedPage,
} from "./plan-schedule";
import { Circle } from "../circles/entities/circle.entity";
import { dayInTimeZone } from "../common/utils/mosque-day";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { isUniqueViolation } from "../common/utils/unique-violation";
import { DueRequest, MemoryService, reviewSettings } from "../memory/memory.service";
import { Recitation } from "../progress/entities/recitation.entity";
import { assertCallerOwnsCircle, assertCanReadStudent, SessionCaller } from "../sessions/session-access";
import { Student } from "../students/entities/student.entity";

export interface PlanToday {
  plan: MemorizationPlan | null;
  nextLesson: NextLesson | null;
  dueReview: number[];
  progress: { memorized: number; total: number } | null;
  /** Whether today (in the mosque's time zone) is one of the plan's study days */
  studyDay: boolean;
}

@Injectable()
export class PlansService {
  constructor(
    @InjectRepository(MemorizationPlan)
    private readonly planRepo: Repository<MemorizationPlan>,
    @InjectRepository(Recitation)
    private readonly recitationRepo: Repository<Recitation>,
    @InjectRepository(Circle)
    private readonly circleRepo: Repository<Circle>,
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
    private readonly memory: MemoryService,
  ) {}

  /** A student's plan and today's lesson and review (staff). */
  async forStudent(studentId: string, mosqueId: string, caller: SessionCaller): Promise<PlanToday> {
    await assertCanReadStudent(this.planRepo.manager, studentId, mosqueId, caller);
    return this.today(studentId, mosqueId);
  }

  /** The student's own plan (student portal). */
  forOwnStudent(studentId: string, mosqueId: string): Promise<PlanToday> {
    return this.today(studentId, mosqueId);
  }

  /** Today's lesson and review for every student of a circle (the session screen). */
  async forCircle(circleId: string, mosqueId: string, caller: SessionCaller): Promise<Record<string, PlanToday>> {
    const circle = await findInMosqueOrFail(this.circleRepo, circleId, mosqueId, "Circle");
    assertCallerOwnsCircle(caller, circle);
    const students = await this.studentRepo.find({ where: { circleId, mosqueId }, select: ["id"] });
    const ids = students.map((s) => s.id);
    if (ids.length === 0) return {};
    const settings = await reviewSettings(this.planRepo.manager, mosqueId);
    const { timeZone } = settings;
    const [plans, recited] = await Promise.all([
      this.planRepo.find({ where: { studentId: In(ids), mosqueId } }),
      this.recitedPages(ids, mosqueId, timeZone),
    ]);
    const due = await this.memory.dueFor(
      this.planRepo.manager,
      new Map(plans.map((p) => [p.studentId, dueRequest(p, recited.get(p.studentId) ?? [])])),
      settings,
    );
    const today = dayInTimeZone(timeZone);
    const byStudent: Record<string, PlanToday> = {};
    for (const id of ids) {
      const plan = plans.find((p) => p.studentId === id) ?? null;
      byStudent[id] = schedule(plan, recited.get(id) ?? [], due.get(id) ?? [], today);
    }
    return byStudent;
  }

  /**
   * Set or change a student's plan (their teacher now, or an admin). A change
   * closes the current version and adds the next one; saving the same
   * settings again changes nothing.
   */
  async save(studentId: string, mosqueId: string, caller: SessionCaller, dto: SavePlanDto): Promise<PlanToday> {
    await assertCanReadStudent(this.planRepo.manager, studentId, mosqueId, caller, { forWrite: true });
    assertTargetFits(dto);
    const wanted = planSettings(dto);
    try {
      await this.planRepo.manager.transaction(async (manager) => {
        const repo = manager.getRepository(MemorizationPlan);
        const current = await repo.findOne({ where: { studentId, mosqueId }, lock: { mode: "pessimistic_write" } });
        if (current && sameSettings(current, wanted)) return;
        const last = await repo.findOne({
          where: { studentId, mosqueId },
          withDeleted: true,
          order: { version: "DESC" },
          select: ["id", "version"],
        });
        if (current) await repo.softRemove(current);
        await repo.save(repo.create({ studentId, mosqueId, ...wanted, version: (last?.version ?? 0) + 1 }));
      });
    } catch (error) {
      // Two first plans saved at once for the same student: the first one stands
      if (!isUniqueViolation(error, "memorization_plan", "student_id")) throw error;
    }
    return this.today(studentId, mosqueId);
  }

  /** Remove a student's plan (their teacher now, or an admin). */
  async remove(studentId: string, mosqueId: string, caller: SessionCaller): Promise<void> {
    await assertCanReadStudent(this.planRepo.manager, studentId, mosqueId, caller, { forWrite: true });
    const plan = await this.planRepo.findOne({ where: { studentId, mosqueId } });
    if (!plan) throw new NotFoundException("This student has no plan");
    await this.planRepo.softRemove(plan);
  }

  private async today(studentId: string, mosqueId: string): Promise<PlanToday> {
    const plan = await this.planRepo.findOne({ where: { studentId, mosqueId } });
    const settings = await reviewSettings(this.planRepo.manager, mosqueId);
    const { timeZone } = settings;
    if (!plan) return schedule(null, [], [], dayInTimeZone(timeZone));
    const recited = (await this.recitedPages([studentId], mosqueId, timeZone)).get(studentId) ?? [];
    const due = await this.memory.dueFor(
      this.planRepo.manager,
      new Map([[studentId, dueRequest(plan, recited)]]),
      settings,
    );
    return schedule(plan, recited, due.get(studentId) ?? [], dayInTimeZone(timeZone));
  }

  /** Each student's recited pages, newest last. */
  private async recitedPages(
    studentIds: string[],
    mosqueId: string,
    timeZone: string | undefined,
  ): Promise<Map<string, RecitedPage[]>> {
    // Only the pages inside each student's plan matter, which keeps this small
    // however long the student's history grows
    const end = `COALESCE(p.target_page, CASE WHEN p.direction = 'forward' THEN ${LAST_PAGE} ELSE ${FIRST_PAGE} END)`;
    const rows: Array<{ studentId: string; pageNumber: number; type: RecitedPage["type"]; quality: string; createdAt: Date }> =
      await this.recitationRepo
        .createQueryBuilder("r")
        .innerJoin(
          MemorizationPlan,
          "p",
          `p.student_id = r.student_id AND p.deleted_at IS NULL
           AND r.page_number BETWEEN LEAST(p.start_page, ${end}) AND GREATEST(p.start_page, ${end})`,
        )
        .select("r.student_id", "studentId")
        .addSelect("r.page_number", "pageNumber")
        .addSelect("r.type", "type")
        .addSelect("r.quality", "quality")
        .addSelect("r.created_at", "createdAt")
        .where("r.student_id IN (:...studentIds)", { studentIds })
        .andWhere("r.mosque_id = :mosqueId", { mosqueId })
        .orderBy("r.created_at", "ASC")
        .getRawMany();
    const byStudent = new Map<string, RecitedPage[]>();
    for (const r of rows) {
      const list = byStudent.get(r.studentId) ?? [];
      list.push({
        pageNumber: r.pageNumber,
        type: r.type,
        quality: r.quality,
        recitedAt: r.createdAt,
        day: dayInTimeZone(timeZone, r.createdAt),
      });
      byStudent.set(r.studentId, list);
    }
    return byStudent;
  }
}

/**
 * What the due review may hold: the pages of the plan the student has
 * memorized by the plan's own rule (on a half-page plan, the page being
 * learned needs both halves), up to the plan's review pages.
 */
function dueRequest(plan: MemorizationPlan, recited: RecitedPage[]): DueRequest {
  return { limit: plan.reviewPages, pages: memorizedPages(plan, recited) };
}

/** What a plan says for today, from the student's recitations and the review due. */
function schedule(plan: MemorizationPlan | null, recited: RecitedPage[], due: number[], today: string): PlanToday {
  if (!plan) return { plan: null, nextLesson: null, dueReview: [], progress: null, studyDay: false };
  return {
    plan,
    nextLesson: nextLesson(plan, recited),
    dueReview: due,
    progress: planProgress(plan, recited),
    studyDay: isStudyDay(plan, today),
  };
}

type PlanSettings = Pick<MemorizationPlan, "direction" | "startPage" | "targetPage" | "newPages" | "reviewPages" | "studyDays">;

/** The teacher's choices as a plan's settings (each day once, in order). */
function planSettings(dto: SavePlanDto): PlanSettings {
  return {
    direction: dto.direction,
    startPage: dto.startPage,
    targetPage: dto.targetPage ?? null,
    newPages: dto.newPages,
    reviewPages: dto.reviewPages,
    studyDays: [...new Set(dto.studyDays)].sort((a, b) => a - b),
  };
}

/** Whether a saved plan already has these settings. */
function sameSettings(plan: MemorizationPlan, wanted: PlanSettings): boolean {
  return (
    plan.direction === wanted.direction &&
    plan.startPage === wanted.startPage &&
    plan.targetPage === wanted.targetPage &&
    plan.newPages === wanted.newPages &&
    plan.reviewPages === wanted.reviewPages &&
    plan.studyDays.join(",") === wanted.studyDays.join(",")
  );
}

/** A target page must lie ahead of the start in the plan's direction. */
function assertTargetFits(dto: SavePlanDto): void {
  if (dto.targetPage === null || dto.targetPage === undefined) return;
  const ahead = dto.direction === PlanDirection.FORWARD ? dto.targetPage >= dto.startPage : dto.targetPage <= dto.startPage;
  if (!ahead) throw new BadRequestException("The target page must come after the start page in the plan's direction");
}
