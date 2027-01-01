/**
 * Progress Service
 *
 * Business logic for tracking student progress (recitations).
 * Integrates with PointsService for automatic point awards.
 * Uses Madinah Mushaf pages (1-604) for tracking.
 * Auto-links pages to their corresponding Surahs.
 */

import { RecitationQuality } from "@halaqat/types";
import { Injectable, Logger } from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, Repository } from "typeorm";

import { databaseDetail, stackWithCauses } from "../common/utils/error-log";
import { sessionWeekIsOver } from "../common/utils/mosque-day";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { CurriculumService } from "../curriculum/curriculum.service";
import { AchievementService } from "../gamification/achievement.service";
import { awardXp } from "../gamification/award-xp";
import { AssessMushafDto } from "./dto/assess-mushaf.dto";
import { AchievementCriteriaType } from "../gamification/entities/achievement.entity";
import { LeagueService } from "../gamification/league.service";
import { refreshPageMemory } from "../memory/page-memory-store";
import { RecitationMistake } from "../mushaf/entities/recitation-mistake.entity";
import { PointsService } from "../points/points.service";
import { BulkRecitationDto } from "./dto/bulk-recitation.dto";
import { RecordRecitationDto } from "./dto/record-recitation.dto";
import { Recitation } from "./entities/recitation.entity";
import { PointRule } from "../points/entities/point-rule.entity";
import { Session } from "../sessions/entities/session.entity";
import {
  assertCanReadRecitation,
  assertCanReadSession,
  assertCanReadStudent,
  loadStudentForSession,
  SessionCaller,
} from "../sessions/session-access";

/**
 * Mapping from RecitationQuality to PointRule key
 */
const QUALITY_TO_RULE_KEY: Record<RecitationQuality, string> = {
  [RecitationQuality.EXCELLENT]: "RECITATION_EXCELLENT",
  [RecitationQuality.VERY_GOOD]: "RECITATION_VERY_GOOD",
  [RecitationQuality.GOOD]: "RECITATION_GOOD",
  [RecitationQuality.ACCEPTABLE]: "RECITATION_ACCEPTABLE",
  [RecitationQuality.POOR]: "RECITATION_POOR",
};

/**
 * Mapping from RecitationQuality to XP Rule key
 */
const QUALITY_TO_XP_RULE_KEY: Record<RecitationQuality, string> = {
  [RecitationQuality.EXCELLENT]: "XP_RECITATION_EXCELLENT",
  [RecitationQuality.VERY_GOOD]: "XP_RECITATION_VERY_GOOD",
  [RecitationQuality.GOOD]: "XP_RECITATION_GOOD",
  [RecitationQuality.ACCEPTABLE]: "XP_RECITATION_ACCEPTABLE",
  [RecitationQuality.POOR]: "XP_RECITATION_POOR",
};

/**
 * Result of a bulk recitation creation
 */
export interface BulkRecitationResult {
  recitations: Recitation[];
  totalPointsAwarded: number;
  pageCount: number;
}

@Injectable()
export class ProgressService {
  private readonly logger = new Logger(ProgressService.name);

  constructor(
    @InjectRepository(Recitation)
    private recitationRepository: Repository<Recitation>,
    @InjectDataSource()
    private dataSource: DataSource,
    private pointsService: PointsService,
    private curriculumService: CurriculumService,
    private leagueService: LeagueService,
    private achievementService: AchievementService,
  ) {}

  /**
   * After a recitation commits: the student takes part in the league of the
   * session's week, and a badge it earned (a juz held firmly, a week kept)
   * unlocks. A failure here never undoes the recitation.
   */
  private async afterRecitationSaved(studentId: string, mosqueId: string, sessionId: string): Promise<void> {
    let day: string | undefined;
    try {
      const session = await this.dataSource
        .createQueryBuilder(Session, "s")
        .select("to_char(s.date, 'YYYY-MM-DD')", "day")
        .where("s.id = :sessionId", { sessionId })
        .getRawOne<{ day: string }>();
      day = session?.day;
      if (day) await this.leagueService.joinWeekOf(studentId, mosqueId, day);
    } catch (error) {
      this.logger.error(`Failed to join the student to the session week's league${databaseDetail(error)}`, stackWithCauses(error));
    }
    try {
      // A juz held firmly can earn a badge; a recitation shows the student
      // came (a comeback), and in a week already over it can complete that week
      const pastWeek = await sessionWeekIsOver(this.dataSource.manager, sessionId, mosqueId);
      this.achievementService.unlockAfterRecord([studentId], [
        AchievementCriteriaType.JUZ_HELD,
        AchievementCriteriaType.COMEBACKS,
        ...(pastWeek ? [AchievementCriteriaType.COMMITMENT_WEEKS] : []),
      ]);
    } catch (error) {
      this.logger.error(`Checking badges after a recitation failed${databaseDetail(error)}`, stackWithCauses(error));
    }
  }

  /**
   * Record a single page recitation and award points automatically.
   * Auto-links the page to its corresponding Surah. The recitation, its
   * points and its XP are saved together: if any part fails, none is kept.
   */
  async recordRecitation(
    dto: RecordRecitationDto,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<Recitation> {
    const saved = await this.dataSource.transaction(async (manager) => {
      // Student and session must both be in the caller's mosque.
      const student = await loadStudentForSession(manager, dto.studentId, dto.sessionId, mosqueId, caller, []);
      await this.leagueService.holdWeekForRecitation(manager, student.mosqueId, dto.sessionId);

      const recitation = await manager.save(
        manager.create(Recitation, {
          studentId: dto.studentId,
          mosqueId: student.mosqueId,
          sessionId: dto.sessionId,
          pageNumber: dto.pageNumber,
          type: dto.type,
          quality: dto.quality,
          mistakesCount: dto.mistakesCount || 0,
          notes: dto.notes || null,
          surahId: this.curriculumService.getSurahIdByPage(dto.pageNumber),
          xpAwarded: await this.recitationXp(manager, dto.quality, student.mosqueId),
          rewardSeen: false,
        }),
      );

      // Points for the quality, plus the per-page points
      await this.pointsService.calculateAndAwardPointsBulk(
        student.mosqueId,
        dto.sessionId,
        [
          { studentId: student.id, ruleKey: QUALITY_TO_RULE_KEY[dto.quality] },
          { studentId: student.id, ruleKey: "RECITATION_PAGE" },
        ],
        manager,
      );
      if (recitation.xpAwarded > 0) await awardXp(manager, student.id, recitation.xpAwarded);
      await refreshPageMemory(manager, student.id, student.mosqueId, [recitation.pageNumber]);
      // (read with its relations in the same transaction, so nothing after the save can fail it)
      return this.loadRecitation(recitation.id, mosqueId, manager);
    });
    await this.afterRecitationSaved(dto.studentId, mosqueId, dto.sessionId);
    return saved;
  }

  /**
   * Record multiple pages in bulk with individual quality per page.
   * Each page gets its own point transaction and auto-linked surahId.
   * All pages, their points and their XP are saved together.
   */
  async recordBulkRecitation(
    dto: BulkRecitationDto,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<BulkRecitationResult> {
    const result = await this.dataSource.transaction(async (manager) => {
      const saved = await this.saveRecitationPages(manager, dto, mosqueId, caller);
      await this.refreshMemoryOf(manager, saved.recitations);
      return saved;
    });
    await this.afterRecitationSaved(dto.studentId, mosqueId, dto.sessionId);
    return result;
  }

  /**
   * Record a full Mushaf assessment: one recitation row per page (awarding
   * points / XP / milestones exactly like {@link recordBulkRecitation}) plus
   * the word-level mistakes marked on each page, linked to that page's new
   * recitation row and reflected in its `mistakesCount`. Everything is saved
   * in one transaction, so a failure never leaves points without mistakes.
   *
   * This is the single source of truth for "recording from the Mushaf" so the
   * student earns the same achievement (إنجاز) and points they would from the
   * page-range recitation wizard.
   */
  async recordMushafAssessment(
    dto: AssessMushafDto,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<BulkRecitationResult> {
    const result = await this.dataSource.transaction(async (manager) => {
      const bulkResult = await this.saveRecitationPages(
        manager,
        {
          studentId: dto.studentId,
          sessionId: dto.sessionId,
          details: dto.pages.map((p) => ({
            pageNumber: p.pageNumber,
            quality: p.quality,
            type: p.type,
          })),
        },
        mosqueId,
        caller,
      );

      // Map page number → created recitation so we can link mistakes. If the
      // same page somehow appears twice, the last write wins — callers send one
      // entry per page.
      const recitationByPage = new Map<number, Recitation>();
      for (const r of bulkResult.recitations) {
        recitationByPage.set(r.pageNumber, r);
      }

      const mistakeEntities: RecitationMistake[] = [];
      for (const page of dto.pages) {
        const recitation = recitationByPage.get(page.pageNumber);
        if (!recitation || !page.mistakes?.length) continue;

        for (const m of page.mistakes) {
          mistakeEntities.push(
            manager.create(RecitationMistake, {
              recitationId: recitation.id,
              studentId: dto.studentId,
              mosqueId: recitation.mosqueId,
              wordLocation: m.wordLocation,
              pageNumber: page.pageNumber,
              surahNumber: m.surahNumber,
              ayahNumber: m.ayahNumber,
              wordPosition: m.wordPosition,
              mistakeType: m.mistakeType,
              notes: m.notes ?? null,
            }),
          );
        }
        recitation.mistakesCount = page.mistakes.length;
        await manager.update(Recitation, { id: recitation.id }, { mistakesCount: recitation.mistakesCount });
      }

      if (mistakeEntities.length > 0) await manager.save(mistakeEntities);
      // After the mistakes, since many mistakes lower a page's grade
      await this.refreshMemoryOf(manager, bulkResult.recitations);
      return bulkResult;
    });
    await this.afterRecitationSaved(dto.studentId, mosqueId, dto.sessionId);
    return result;
  }

  /** Brings the stability of the recited pages up to date, in the same transaction. */
  private async refreshMemoryOf(manager: EntityManager, recitations: Recitation[]): Promise<void> {
    const first = recitations[0];
    if (!first) return;
    const pages = [...new Set(recitations.map((r) => r.pageNumber))];
    await refreshPageMemory(manager, first.studentId, first.mosqueId, pages);
  }

  /**
   * Saves one recitation per page with its points and XP, inside the caller's
   * transaction. Student and session must both be in the caller's mosque.
   */
  private async saveRecitationPages(
    manager: EntityManager,
    dto: BulkRecitationDto,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<BulkRecitationResult> {
    const student = await loadStudentForSession(manager, dto.studentId, dto.sessionId, mosqueId, caller, []);
    await this.leagueService.holdWeekForRecitation(manager, student.mosqueId, dto.sessionId);

    const toSave: Recitation[] = [];
    for (const detail of dto.details) {
      toSave.push(
        manager.create(Recitation, {
          studentId: dto.studentId,
          mosqueId: student.mosqueId,
          sessionId: dto.sessionId,
          pageNumber: detail.pageNumber,
          type: detail.type,
          quality: detail.quality,
          mistakesCount: 0,
          notes: null,
          surahId: this.curriculumService.getSurahIdByPage(detail.pageNumber),
          xpAwarded: await this.recitationXp(manager, detail.quality, student.mosqueId),
          rewardSeen: false,
        }),
      );
    }
    const recitations = await manager.save(toSave);

    const transactions = await this.pointsService.calculateAndAwardPointsBulk(
      student.mosqueId,
      dto.sessionId,
      dto.details.flatMap((detail) => [
        { studentId: student.id, ruleKey: QUALITY_TO_RULE_KEY[detail.quality] },
        { studentId: student.id, ruleKey: "RECITATION_PAGE" },
      ]),
      manager,
    );

    const totalXp = recitations.reduce((sum, r) => sum + r.xpAwarded, 0);
    if (totalXp > 0) await awardXp(manager, student.id, totalXp);

    return {
      recitations,
      totalPointsAwarded: transactions.reduce((sum, t) => sum + t.amount, 0),
      pageCount: recitations.length,
    };
  }

  /** XP the mosque's active rule gives for this quality (0 when off or missing). */
  private async recitationXp(
    manager: EntityManager,
    quality: RecitationQuality,
    mosqueId: string,
  ): Promise<number> {
    const rule = await manager.findOne(PointRule, {
      where: { key: QUALITY_TO_XP_RULE_KEY[quality], mosqueId },
    });
    return rule?.isActive ? rule.points : 0;
  }

  /**
   * Get a single recitation by ID
   */
  async findOne(id: string, mosqueId: string, caller: SessionCaller): Promise<Recitation> {
    const recitation = await this.loadRecitation(id, mosqueId);
    await assertCanReadRecitation(this.recitationRepository.manager, recitation, mosqueId, caller);
    return recitation;
  }

  /** The recitation with its student, session and surah, for a caller already checked. */
  private loadRecitation(id: string, mosqueId: string, manager: EntityManager = this.recitationRepository.manager): Promise<Recitation> {
    return findInMosqueOrFail(manager.getRepository(Recitation), id, mosqueId, "Recitation", {
      student: true,
      session: true,
      surah: true,
    });
  }

  /**
   * Get all recitations for a student
   */
  async getStudentRecitations(
    studentId: string,
    mosqueId: string,
    caller: SessionCaller,
    limit: number = 50,
  ): Promise<Recitation[]> {
    // Another mosque's student is a 404, another teacher's student a 403
    await assertCanReadStudent(this.recitationRepository.manager, studentId, mosqueId, caller);
    return this.recitationRepository.find({
      where: { studentId, mosqueId },
      relations: ["surah", "session"],
      order: { createdAt: "DESC" },
      take: limit,
    });
  }

  /**
   * Get all recitations for a session
   */
  async getSessionRecitations(
    sessionId: string,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<Recitation[]> {
    // Another mosque's session is a 404, another teacher's session a 403
    await assertCanReadSession(this.recitationRepository.manager, sessionId, mosqueId, caller);
    return this.recitationRepository.find({
      where: { sessionId, mosqueId },
      relations: ["student", "surah"],
      order: { createdAt: "ASC" },
    });
  }

  /**
   * Get total distinct pages memorized by a student
   */
  async getTotalPagesMemorized(
    studentId: string,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<number> {
    // Another mosque's student is a 404, another teacher's student a 403
    await assertCanReadStudent(this.recitationRepository.manager, studentId, mosqueId, caller);
    const result = await this.recitationRepository
      .createQueryBuilder("r")
      .select("COUNT(DISTINCT r.pageNumber)", "count")
      .where("r.studentId = :studentId", { studentId })
      .andWhere("r.mosqueId = :mosqueId", { mosqueId })
      .getRawOne();

    return parseInt(result?.count || "0", 10);
  }
}
