import {
  getCampaignConfig,
  getCampaignForm,
  FormQuestion,
  UserRole,
} from "@halaqat/types";
import {
  BadRequestException,
  Injectable,
  Logger,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import * as ExcelJS from "exceljs";
import { Between, In, Repository } from "typeorm";

import { lastCountedSubmission, mosqueToday, recordDailySubmission, standingStreak } from "./daily-streak";
import { dayAfter, usableShields } from "../gamification/streak-shields";
import { SubmitDailyChallengeDto } from "./dto/submit-daily-challenge.dto";
import { Campaign } from "./entities/campaign.entity";
import { DailySubmission } from "./entities/daily-submission.entity";
import { Circle } from "../circles/entities/circle.entity";
import { findInMosqueOrFail, lockMosque } from "../common/utils/tenant-scope";
import { writableFields } from "../common/utils/writable-fields";
import { AchievementService } from "../gamification/achievement.service";
import { awardXp } from "../gamification/award-xp";
import { LeagueService } from "../gamification/league.service";
import { SeasonalEventService } from "../gamification/seasonal-event.service";
import { assertCallerOwnsCircle, SessionCaller } from "../sessions/session-access";
import { Student } from "../students/entities/student.entity";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class DailyChallengeService {
  private readonly logger = new Logger(DailyChallengeService.name);

  constructor(
    @InjectRepository(DailySubmission)
    private submissionRepo: Repository<DailySubmission>,
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
    @InjectRepository(Circle)
    private circleRepo: Repository<Circle>,
    private leagueService: LeagueService,
    private eventService: SeasonalEventService,
    private achievementService: AchievementService,
  ) {}

  /**
   * Resolves a campaign id or a legacy key (e.g. "ramadan") to one of the
   * mosque's campaigns: the id itself if it is the mosque's, otherwise the
   * mosque's active campaign, otherwise its newest one.
   */
  private async findCampaign(campaignParam: string | undefined, mosqueId: string): Promise<Campaign | null> {
    const campaigns = this.submissionRepo.manager.getRepository(Campaign);
    if (campaignParam && UUID_RE.test(campaignParam)) {
      return findInMosqueOrFail(campaigns, campaignParam, mosqueId, "Campaign");
    }
    return (
      (await campaigns.findOne({ where: { mosqueId, isActive: true } })) ??
      (await campaigns.findOne({ where: { mosqueId }, order: { createdAt: "DESC" } }))
    );
  }

  /** Like findCampaign, but a mosque with no campaign is a 400. */
  private async resolveCampaign(campaignParam: string | undefined, mosqueId: string): Promise<Campaign> {
    const campaign = await this.findCampaign(campaignParam, mosqueId);
    if (!campaign) {
      throw new BadRequestException("No campaigns available");
    }
    return campaign;
  }

  /** The campaign's id, or null when the mosque has no campaign (reads then return nothing). */
  private async findCampaignId(campaignParam: string, mosqueId: string): Promise<string | null> {
    return (await this.findCampaign(campaignParam, mosqueId))?.id ?? null;
  }

  /**
   * Submit daily challenge
   */
  async submit(dto: SubmitDailyChallengeDto, mosqueId: string, caller: SessionCaller) {
    const student = await findInMosqueOrFail(this.studentRepo, dto.studentId, mosqueId, "Student", {
      circle: true,
    });
    assertCallerOwnsCircle(caller, student.circle);
    const rawCampaignParam = dto.campaignKey || "ramadan";
    const campaign = await this.resolveCampaign(dto.campaignId ?? rawCampaignParam, mosqueId);
    // Only the running campaign takes new days: the streak, shields and
    // multipliers all follow it
    if (!campaign.isActive) {
      throw new BadRequestException("This campaign isn't running now");
    }

    // Retrieve form config - prefer DB config, fallback to legacy hardcoded types
    const config = Object.keys(campaign.formConfig || {}).length > 0 
      ? campaign.formConfig 
      : getCampaignConfig(rawCampaignParam);

    if (!config) {
        throw new BadRequestException("Invalid campaign config");
    }

    // XP from the form; the streak and event multipliers are applied when recorded
    const baseXp = this.calculateXPFromFormConfig(dto.submissionData, config);
    const activeEvent = await this.eventService.getActiveEvent(mosqueId);

    // Same rules as when a student records it themselves: one shield per
    // missed day, the student's XP and level, and the weekly league
    const result = await this.submissionRepo.manager.transaction(async (manager) => {
      const recorded = await recordDailySubmission(manager, {
        studentId: student.id,
        campaignId: campaign.id,
        localDate: dto.localDate,
        submissionData: dto.submissionData,
        baseXp,
        eventMultiplier: activeEvent?.xpMultiplier ?? 1.0,
        alreadyRecordedMessage: "This student already has today's challenge recorded",
      });
      // Streak badges unlock as soon as the day is recorded
      await this.achievementService.evaluateAchievements(student.id, manager);
      return recorded;
    });

    try {
      await this.leagueService.addWeeklyXp(student.id, result.earnedXp);
    } catch (error) {
      this.logger.error(`Failed to add weekly league XP after a daily challenge: ${String(error)}`);
    }

    return {
      ...result.submission,
      shieldsUsed: result.shieldsUsed,
      shieldEarned: result.shieldEarned,
      streakShields: usableShields(result.streakShields),
    };
  }

  /**
   * Calculate XP from submission data and campaign formConfig.
   * Supports both FormQuestion[] (new) and legacy CampaignConfig formats.
   */
  private calculateXPFromFormConfig(
    submissionData: Record<string, unknown>,
    formConfig: Record<string, any>,
  ): number {
    const submittedXp = (formConfig.submitted_xp as number) ?? 0;
    let totalXp = submittedXp;

    const questions = formConfig.questions;
    if (!questions || typeof questions !== "object") return totalXp;

    if (Array.isArray(questions)) {
      for (const q of questions as FormQuestion[]) {
        const val = submissionData[q.id];
        if (val === undefined || val === null) continue;

        switch (q.type) {
          case "GRID":
            if (typeof val === "object" && q.columns) {
              const xpMap = Object.fromEntries(q.columns.map((c) => [c.value, c.xp]));
              for (const colVal of Object.values(val)) {
                totalXp += xpMap[colVal as string] ?? 0;
              }
            }
            break;
          case "BOOLEAN":
            totalXp += val === true ? (q.xpYes ?? 0) : (q.xpNo ?? 0);
            break;
          case "NUMBER": {
            const num = Math.min(Number(val) || 0, q.max ?? Infinity);
            totalXp += num * (q.multiplier ?? 0);
            break;
          }
          case "SELECT":
            if (q.options) {
              const opt = q.options.find((o) => o.value === val);
              totalXp += opt?.xp ?? 0;
            }
            break;
        }
      }
      return totalXp;
    }

    const legacy = questions as Record<string, { type: string; xpMap?: Record<string, number>; xpYes?: number; xpNo?: number; multiplier?: number; max?: number }>;
    for (const [key, qConfig] of Object.entries(legacy)) {
      const val = submissionData[key];
      if (val === undefined || val === null) continue;

      switch (qConfig.type) {
        case "GRID":
          if (typeof val === "object" && qConfig.xpMap) {
            for (const colVal of Object.values(val)) {
              totalXp += qConfig.xpMap[colVal as string] ?? 0;
            }
          }
          break;
        case "BOOLEAN":
          totalXp += val === true ? (qConfig.xpYes ?? 0) : (qConfig.xpNo ?? 0);
          break;
        case "NUMBER": {
          const num = Math.min(Number(val) || 0, qConfig.max ?? Infinity);
          totalXp += num * (qConfig.multiplier ?? 0);
          break;
        }
      }
    }

    return totalXp;
  }

  /**
   * Get the active campaign
   * Returns form config for the currently active campaign. Used by /ramadan and student portals.
   */
  async getActiveCampaign(mosqueId: string) {
    const campaign = await this.submissionRepo.manager.findOne(Campaign, {
      where: { mosqueId, isActive: true },
      select: ["id", "title", "startDate", "endDate", "formConfig"],
    });
    if (!campaign) {
      return { campaign: null, config: null, campaignId: null };
    }
    return {
      campaignId: campaign.id,
      title: campaign.title,
      startDate: campaign.startDate,
      endDate: campaign.endDate,
      config: campaign.formConfig,
    };
  }

  /**
   * Get the mosque's circles
   */
  async getCircles(mosqueId: string, caller: SessionCaller) {
    return this.circleRepo.find({
      where: caller.role === UserRole.TEACHER ? { mosqueId, teacherId: caller.id } : { mosqueId },
      select: ["id", "name"],
      order: { name: "ASC" },
    });
  }

  /**
   * Get students of one of the mosque's circles
   */
  async getStudents(circleId: string, mosqueId: string, caller: SessionCaller) {
    assertCallerOwnsCircle(caller, await findInMosqueOrFail(this.circleRepo, circleId, mosqueId, "Circle"));
    return this.studentRepo.find({
      where: { circleId, mosqueId },
      select: ["id", "name"],
      order: { name: "ASC" },
    });
  }

  /**
   * Get basic info + current streak of a student of the mosque
   */
  async getStudentInfo(
    studentId: string,
    mosqueId: string,
    caller: SessionCaller,
    campaignParam: string = "ramadan",
  ) {
    const found = await findInMosqueOrFail(this.studentRepo, studentId, mosqueId, "Student", {
      circle: true,
    });
    assertCallerOwnsCircle(caller, found.circle);
    const student = { id: found.id, name: found.name };
    // Only a running campaign takes days, so a stopped one shows no streak
    const campaign = await this.findCampaign(campaignParam, mosqueId);
    const campaignId = campaign?.isActive ? campaign.id : null;

    const manager = this.submissionRepo.manager;
    const todayStr = await mosqueToday(manager, mosqueId);
    const lastSubmission = campaignId
      ? await manager.findOne(DailySubmission, {
          where: { studentId, campaignId },
          order: { submissionDate: "DESC" },
          select: ["id", "submissionDate"],
        })
      : null;
    const hasSubmittedToday = campaignId
      ? await manager.exists(DailySubmission, { where: { studentId, campaignId, submissionDate: todayStr } })
      : false;

    // The streak still stands if the shields can cover the missed days (one
    // shield per day); submissions before an admin reset don't count
    const counted = campaignId
      ? await lastCountedSubmission(manager, found.id, campaignId, dayAfter(todayStr))
      : null;
    const currentStreak = standingStreak(usableShields(found.streakShields), counted, todayStr);

    return {
      ...student,
      currentStreak,
      // The shields that count: none while the streak is paused, like the streak above
      streakShields: usableShields(found.streakShields),
      lastSubmissionDate: lastSubmission?.submissionDate || null,
      hasSubmittedToday,
    };
  }

  /**
   * Get the mosque leaderboard
   */
  async getLeaderboard(mosqueId: string, campaignParam: string = "ramadan") {
    const campaignId = await this.findCampaignId(campaignParam, mosqueId);
    if (!campaignId) return { students: [], circleAverages: [] };
    const results = await this.submissionRepo
      .createQueryBuilder("submission")
      .select("submission.studentId", "studentId")
      .addSelect("SUM(submission.xpEarned)", "totalXp")
      .addSelect("MAX(submission.streak)", "maxStreak")
      .innerJoin("submission.student", "student")
      .addSelect("student.name", "name")
      .where("submission.mosqueId = :mosqueId", { mosqueId })
      .andWhere("submission.campaignId = :campaignId", { campaignId })
      .groupBy("submission.studentId")
      .addGroupBy("student.name")
      .orderBy("SUM(submission.xpEarned)", "DESC")
      .limit(50)
      .getRawMany();

    const students = results.map((r) => ({
      studentId: r.studentId,
      name: r.name,
      totalXp: Number(r.totalXp),
      streak: Number(r.maxStreak),
    }));

    // Circle averages
    const circleResults = await this.submissionRepo
      .createQueryBuilder("submission")
      .select("student.circleId", "circleid")
      .addSelect("circle.name", "circlename")
      .addSelect("COUNT(DISTINCT submission.studentId)", "studentcount")
      .addSelect("SUM(submission.xpEarned)", "totalxp")
      .addSelect("AVG(sub_totals.studenttotal)", "avgxp")
      .innerJoin("submission.student", "student")
      .innerJoin("student.circle", "circle")
      .innerJoin(
        (qb) =>
          qb
            .select("s.studentId", "sid")
            .addSelect("SUM(s.xpEarned)", "studenttotal")
            .from("daily_submission", "s")
            .where("s.mosqueId = :mosqueId", { mosqueId })
            .andWhere("s.campaignId = :campaignId", { campaignId })
            .groupBy("s.studentId"),
        "sub_totals",
        "sub_totals.sid = submission.studentId",
      )
      .where("submission.mosqueId = :mosqueId", { mosqueId })
      .andWhere("submission.campaignId = :campaignId", { campaignId })
      .groupBy("student.circleId")
      .addGroupBy("circle.name")
      .orderBy("AVG(sub_totals.studenttotal)", "DESC")
      .getRawMany();

    const circleAverages = circleResults.map((r) => ({
      circleId: r.circleid,
      circleName: r.circlename,
      studentCount: Number(r.studentcount),
      totalXp: Number(r.totalxp),
      avgXp: Math.round(Number(r.avgxp)),
    }));

    return { students, circleAverages };
  }

  /**
   * Get Weekly Submissions for a Circle (Teacher View)
   */
  async getWeeklySubmissions(
    circleId: string,
    mosqueId: string,
    caller: SessionCaller,
    startDateStr: string,
    campaignParam: string = "ramadan",
  ) {
    assertCallerOwnsCircle(caller, await findInMosqueOrFail(this.circleRepo, circleId, mosqueId, "Circle"));
    const campaignId = await this.findCampaignId(campaignParam, mosqueId);
    const students = await this.studentRepo.find({
      where: { circleId, mosqueId },
      select: ["id", "name"],
      order: { name: "ASC" },
    });

    if (!students.length) {
      return [];
    }

    const startDate = new Date(startDateStr);
    const endDate = new Date(startDate);
    endDate.setDate(endDate.getDate() + 6);
    const endDateStr = endDate.toISOString().split("T")[0];

    const submissions = !campaignId ? [] : await this.submissionRepo
      .createQueryBuilder("submission")
      .select([
        "submission.id",
        "submission.studentId",
        "submission.submissionDate",
        "submission.xpEarned",
        "submission.streak",
      ])
      .where("submission.studentId IN (:...studentIds)", {
        studentIds: students.map((s) => s.id),
      })
      .andWhere("submission.campaignId = :campaignId", { campaignId })
      .andWhere("submission.mosqueId = :mosqueId", { mosqueId })
      .andWhere("submission.submissionDate >= :startDate", {
        startDate: startDateStr,
      })
      .andWhere("submission.submissionDate <= :endDate", { endDate: endDateStr })
      .getMany();

    return students.map((student) => {
      const studentSubmissions: Record<string, any> = {};
      submissions
        .filter((sub) => sub.studentId === student.id)
        .forEach((sub) => {
          studentSubmissions[sub.submissionDate] = {
            id: sub.id,
            xp: sub.xpEarned,
            streak: sub.streak,
          };
        });

      return {
        studentId: student.id,
        name: student.name,
        submissions: studentSubmissions,
      };
    });
  }

  /**
   * Get single submission by ID with full data
   */
  async getSubmissionById(id: string, mosqueId: string, caller: SessionCaller) {
    const submission = await findInMosqueOrFail(this.submissionRepo, id, mosqueId, "Submission", {
      student: { circle: true },
    });
    assertCallerOwnsCircle(caller, submission.student.circle);

    return {
      id: submission.id,
      studentName: submission.student.name,
      date: submission.submissionDate,
      totalXp: submission.xpEarned,
      details: submission.submissionData,
    };
  }

  // ─── Admin Methods ───────────────────────────────────────────────────────

  /**
   * Flatten a JSONB submission into a flat object using the form config.
   * Used by the Excel export engine.
   */
  private flattenSubmission(
    data: Record<string, any>,
    formQuestions: FormQuestion[],
  ): Record<string, string | number> {
    const flat: Record<string, string | number> = {};

    for (const question of formQuestions) {
      const val = data[question.id];

      switch (question.type) {
        case "GRID": {
          const rows = question.rows || [];
          const columns = question.columns || [];
          const gridData = (val as Record<string, string>) || {};

          for (const row of rows) {
            const colValue = gridData[row];
            const colLabel =
              columns.find((c) => c.value === colValue)?.label || colValue || "";
            flat[`${question.title} (${row})`] = colLabel;
          }
          break;
        }
        case "BOOLEAN":
          flat[question.title] = val === true ? "✓" : "✗";
          break;
        case "NUMBER":
          flat[question.title] = Number(val) || 0;
          break;
        default:
          flat[question.title] = String(val ?? "");
      }
    }

    return flat;
  }

  /**
   * Export submissions to Excel (Admin)
   * Returns an ExcelJS Workbook ready to stream.
   */
  async exportToExcel(
    mosqueId: string,
    campaignParam: string,
    startDate: string,
    endDate: string,
  ): Promise<ExcelJS.Workbook> {
    const campaign = await this.resolveCampaign(campaignParam, mosqueId);
    const campaignId = campaign.id;

    // Determine form questions from campaign config (array or record format)
    let formQuestions: FormQuestion[] = [];
    const q = campaign.formConfig?.questions;
    if (Array.isArray(q)) {
      formQuestions = q as FormQuestion[];
    } else if (q && typeof q === "object") {
      formQuestions = Object.entries(q).map(([id, v]) => ({ ...(v as any), id } as FormQuestion));
    } else {
      formQuestions = getCampaignForm(campaignParam);
    }

    // Fetch all submissions in range with relations
    const submissions = await this.submissionRepo.find({
      where: {
        campaignId,
        mosqueId,
        submissionDate: Between(startDate, endDate) as any,
      },
      relations: ["student", "student.circle"],
      order: { submissionDate: "ASC" },
    });

    // Build dynamic column headers from form config
    const dynamicHeaders: string[] = [];
    for (const q of formQuestions) {
      if (q.type === "GRID" && q.rows) {
        for (const row of q.rows) {
          dynamicHeaders.push(`${q.title} (${row})`);
        }
      } else {
        dynamicHeaders.push(q.title);
      }
    }

    // Create workbook
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Submissions");

    // Define columns
    worksheet.columns = [
      { header: "التاريخ", key: "date", width: 14 },
      { header: "اسم الطالب", key: "studentName", width: 25 },
      { header: "الحلقة", key: "circleName", width: 20 },
      { header: "مجموع النقاط", key: "totalXp", width: 14 },
      ...dynamicHeaders.map((h) => ({ header: h, key: h, width: 20 })),
    ];

    // Style header row
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true };
    headerRow.alignment = { horizontal: "center" as const };

    // Add data rows
    for (const sub of submissions) {
      const flat = this.flattenSubmission(sub.submissionData, formQuestions);

      worksheet.addRow({
        date: sub.submissionDate,
        studentName: sub.student?.name || "—",
        circleName: sub.student?.circle?.name || "—",
        totalXp: sub.xpEarned,
        ...flat,
      });
    }

    return workbook;
  }

  /**
   * Get paginated student submissions for Admin Dashboard.
   * Paginates students (not submissions) for consistent matrix view.
   */
  async getAdminSubmissionsList(
    mosqueId: string,
    page: number = 1,
    limit: number = 20,
    startDate: string,
    endDate: string,
    campaignParam: string = "ramadan",
  ) {
    const campaignId = await this.findCampaignId(campaignParam, mosqueId);
    const skip = (page - 1) * limit;

    // 1. Paginate students
    const [students, total] = await this.studentRepo.findAndCount({
      where: { mosqueId },
      select: ["id", "name", "circleId"],
      relations: ["circle"],
      order: { name: "ASC" },
      skip,
      take: limit,
    });

    if (!students.length) {
      return {
        data: [],
        meta: { total, page, lastPage: Math.ceil(total / limit) || 1 },
      };
    }

    // 2. Fetch submissions for these students in range
    const studentIds = students.map((s) => s.id);
    const submissions = !campaignId ? [] : await this.submissionRepo.find({
      where: {
        studentId: In(studentIds),
        mosqueId,
        campaignId,
        submissionDate: Between(startDate, endDate) as any,
      },
      select: ["id", "studentId", "submissionDate", "xpEarned", "streak"],
    });

    // 3. Map to matrix format
    const data = students.map((student) => {
      const studentSubs: Record<string, any> = {};
      submissions
        .filter((s) => s.studentId === student.id)
        .forEach((s) => {
          studentSubs[s.submissionDate] = {
            id: s.id,
            xp: s.xpEarned,
            streak: s.streak,
          };
        });

      return {
        student: {
          id: student.id,
          name: student.name,
          circleName: student.circle?.name || null,
        },
        submissions: studentSubs,
      };
    });

    return {
      data,
      meta: {
        total,
        page,
        lastPage: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Override Engine (Admin)
   * Manually update a past submission's data and XP.
   * Adjusts the student's total XP based on the delta.
   */
  async overrideSubmission(
    submissionId: string,
    mosqueId: string,
    dto: { submissionData?: Record<string, any>; xpEarned?: number },
  ) {
    const submission = await findInMosqueOrFail(
      this.submissionRepo,
      submissionId,
      mosqueId,
      "Submission",
      { student: true },
    );

    const queryRunner = this.submissionRepo.manager.connection.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();
    let xpDelta = 0;

    try {
      // Lock the row and work from its current XP, so two overrides at the
      // same time can't both apply the same difference.
      const locked = await queryRunner.manager.findOneOrFail(DailySubmission, {
        where: { id: submission.id },
        lock: { mode: "pessimistic_write" },
      });

      // Update basic fields
      if (dto.submissionData) {
        locked.submissionData = dto.submissionData;
      }

      if (dto.xpEarned !== undefined) {
        xpDelta = dto.xpEarned - locked.xpEarned;
        locked.xpEarned = dto.xpEarned;
      }

      await queryRunner.manager.save(locked);

      // If XP changed, move the student's XP by the difference: only the XP,
      // level, title and milestones change, and the level never goes down.
      if (xpDelta !== 0) {
        await awardXp(queryRunner.manager, submission.studentId, xpDelta);
      }

      await queryRunner.commitTransaction();
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }

    // The weekly league follows the correction when the XP was earned this
    // (UTC) league week. The UTC day it was recorded is worked out in the
    // database, where created_at was written.
    try {
      if (xpDelta !== 0) {
        const [row] = await this.submissionRepo.query(
          `SELECT to_char((created_at AT TIME ZONE current_setting('TimeZone')) AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day
             FROM daily_submission WHERE id = $1`,
          [submission.id],
        );
        if (row?.day) await this.leagueService.correctWeeklyXp(submission.studentId, xpDelta, row.day);
      }
    } catch (error) {
      this.logger.error(`Failed to correct weekly league XP after an override: ${String(error)}`);
    }

    // Read it back after the commit, so the student's XP and level are current
    return this.submissionRepo.findOneOrFail({
      where: { id: submission.id },
      relations: { student: true },
    });
  }

  /**
   * Reset Streaks (Admin)
   * Bulk reset the `current_streak` column to 0 for all students.
   * Does NOT reset total_xp or max_streak.
   * Always limited to the caller's mosque, optionally to one of its circles.
   */
  async resetStreaks(mosqueId: string, circleId?: string) {
    const qb = this.studentRepo
      .createQueryBuilder()
      .update(Student)
      // The time of the reset makes earlier submissions stop counting, in every campaign
      .set({ currentStreak: 0, streakResetAt: () => "now()" })
      .where("mosque_id = :mosqueId", { mosqueId });

    if (circleId) {
      qb.andWhere("circle_id = :circleId", { circleId });
    }

    const result = await qb.execute();
    const affected = Number(result.affected) || 0;

    return {
      success: true,
      affected,
      message: `Reset currentStreak to 0 for ${affected} student(s)`,
    };
  }
  /**
   * Create a campaign for the admin's mosque (Admin).
   * Making it active deactivates the mosque's other active campaign.
   */
  async createCampaign(dto: Partial<Campaign>, mosqueId: string) {
    return this.submissionRepo.manager.transaction(async (manager) => {
      await lockMosque(manager, mosqueId);
      if (dto.isActive) {
        await manager.update(Campaign, { mosqueId, isActive: true }, { isActive: false });
      }
      return manager.save(manager.create(Campaign, { ...writableFields(dto, ["submissions"]), mosqueId }));
    });
  }

  /**
   * List the mosque's campaigns (Admin)
   */
  async getCampaigns(mosqueId: string) {
    return this.submissionRepo.manager.find(Campaign, {
      where: { mosqueId },
      order: { createdAt: "DESC" },
    });
  }

  /**
   * Update one of the mosque's campaigns (Admin)
   */
  async updateCampaign(id: string, mosqueId: string, dto: Partial<Campaign>) {
    return this.submissionRepo.manager.transaction(async (manager) => {
      await lockMosque(manager, mosqueId);
      const campaign = await findInMosqueOrFail(manager.getRepository(Campaign), id, mosqueId, "Campaign");
      if (dto.isActive && !campaign.isActive) {
        await manager.update(Campaign, { mosqueId, isActive: true }, { isActive: false });
      }
      Object.assign(campaign, writableFields(dto, ["submissions"]));
      return manager.save(campaign);
    });
  }
}
