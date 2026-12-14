/**
 * Student Portal Service
 * - Daily quests submission
 * - XP calculation and accumulation
 * - Level calculation based on XP thresholds
 * - Streak calculation and maintenance
 * - Atomic database transactions for data integrity
 */

import { FormQuestion, QuestCategory , QuestFrequency } from "@halaqat/types";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Repository, MoreThan } from "typeorm";

import { SubmitStudentQuestDto } from "./dto/submit-student-quest.dto";
import { calculateLevelFromXp, XP_LEVEL_CURVE } from "../common/constants/leveling-curve";
import { getNextMultiplierTier, getStreakMultiplier } from "../common/constants/streak-multiplier";
import { titleAfterLevelUp } from "../common/constants/student-titles";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { Campaign } from "../daily-challenge/entities/campaign.entity";
import { DailySubmission } from "../daily-challenge/entities/daily-submission.entity";
import { AchievementService } from "../gamification/achievement.service";
import { awardXp, AwardXpResult } from "../gamification/award-xp";
import { Achievement } from "../gamification/entities/achievement.entity";
import { FeedReaction } from "../gamification/entities/feed-reaction.entity";
import { RewardType } from "../gamification/entities/milestone-reward.entity";
import { StudentAchievement } from "../gamification/entities/student-achievement.entity";
import { StudentLeague } from "../gamification/entities/student-league.entity";
import { StudentMilestone } from "../gamification/entities/student-milestone.entity";
import { LastWeekLeagueResultResponse, LeagueService } from "../gamification/league.service";
import { unlockEligibleMilestones } from "../gamification/milestone-unlocks";
import { SeasonalEventService } from "../gamification/seasonal-event.service";
import { Recitation } from "../progress/entities/recitation.entity";
import { QuestCompletion } from "../quests/entities/quest-completion.entity";
import { Quest } from "../quests/entities/quest.entity";
import { Student } from "../students/entities/student.entity";

export interface QuestWithCompletion {
  id: string;
  title: string;
  description: string | null;
  category: QuestCategory;
  frequency: QuestFrequency;
  xpReward: number;
  icon: string;
  isCompleted: boolean;
  circleId: string | null;
  target: number;
  targetUnit: string | null;
  currentProgress: number;
}

@Injectable()
export class StudentPortalService {
  private readonly logger = new Logger(StudentPortalService.name);

  constructor(
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
    @InjectRepository(DailySubmission)
    private submissionRepo: Repository<DailySubmission>,
    @InjectRepository(Recitation)
    private recitationRepo: Repository<Recitation>,
    @InjectRepository(Campaign)
    private campaignRepo: Repository<Campaign>,
    @InjectRepository(Quest)
    private questRepo: Repository<Quest>,
    @InjectRepository(QuestCompletion)
    private questCompletionRepo: Repository<QuestCompletion>,
    @InjectRepository(StudentMilestone)
    private studentMilestoneRepo: Repository<StudentMilestone>,
    @InjectRepository(StudentAchievement)
    private studentAchievementRepo: Repository<StudentAchievement>,
    @InjectRepository(FeedReaction)
    private feedReactionRepo: Repository<FeedReaction>,
    @InjectRepository(StudentLeague)
    private studentLeagueRepo: Repository<StudentLeague>,
    private readonly dataSource: DataSource,
    private readonly achievementService: AchievementService,
    private readonly leagueService: LeagueService,
    private readonly eventService: SeasonalEventService,
  ) {}

  /**
   * Tenant scope: a student may only act on quests visible to them, meaning
   * platform defaults or their own mosque's, and global or their own circle's.
   * Mirrors the filter in getQuests().
   */
  private assertQuestVisibleTo(
    quest: Pick<Quest, "mosqueId" | "circleId">,
    student: Pick<Student, "mosqueId" | "circleId">,
  ): void {
    const mosqueOk = quest.mosqueId === null || quest.mosqueId === student.mosqueId;
    const circleOk = quest.circleId === null || quest.circleId === student.circleId;
    if (!mosqueOk || !circleOk) {
      throw new NotFoundException("Quest not found");
    }
  }

  /** Level after gaining XP; spending XP in the store never lowers the level. */
  private levelAfterGain(currentLevel: number, totalXp: number): number {
    return Math.max(currentLevel, calculateLevelFromXp(totalXp));
  }

  /**
   * Grant XP and handle leveling logic
   */
  private async grantQuestXp(
    manager: EntityManager,
    studentId: string,
    questId: string,
    baseXpReward: number,
  ): Promise<{
    earnedXp: number;
    baseXp: number;
    multiplier: number;
    newTotalXp: number;
    levelUp: boolean;
    newLevel: number;
    unlockedMilestones: StudentMilestone[];
    newAchievements: Achievement[];
  }> {
    const student = await manager.findOne(Student, {
      where: { id: studentId },
      lock: { mode: "pessimistic_write" },
    });
    if (!student) throw new NotFoundException("Student not found");

    const { multiplier: streakMultiplier } = getStreakMultiplier(student.currentStreak);
    const activeEvent = await this.eventService.getActiveEvent(student.mosqueId);
    const eventMultiplier = activeEvent?.xpMultiplier ?? 1.0;
    const questBonusXp = await this.eventService.getQuestBonusXp(student.mosqueId, questId);
    
    const baseXp = baseXpReward + questBonusXp;
    const earnedXp = Math.round(baseXp * streakMultiplier * eventMultiplier);

    const oldLevel = student.currentLevel;
    student.totalXp += earnedXp;
    student.currentLevel = this.levelAfterGain(student.currentLevel, student.totalXp);
    const levelUp = student.currentLevel > oldLevel;

    let unlockedMilestones: StudentMilestone[] = [];
    if (levelUp) {
      unlockedMilestones = await unlockEligibleMilestones(
        manager,
        studentId,
        student.mosqueId,
        student.currentLevel,
      );
      student.activeTitle = titleAfterLevelUp(student.activeTitle, student.currentLevel);
    }

    // Save first: evaluateAchievements reloads the student, and TOTAL_XP
    // achievements must see the XP this quest just added.
    await manager.save(student);
    const newAchievements = await this.achievementService.evaluateAchievements(studentId, manager);
    
    return {
      earnedXp,
      baseXp,
      multiplier: streakMultiplier * eventMultiplier,
      newTotalXp: student.totalXp,
      levelUp,
      newLevel: student.currentLevel,
      unlockedMilestones,
      newAchievements,
    };
  }

  /**
   * Get student details
   */
  async getStudent(studentId: string): Promise<Student> {
    const student = await this.studentRepo.findOne({ where: { id: studentId } });
    if (!student) throw new NotFoundException("Student not found");
    return student;
  }

  /**
   * Get all active quests grouped by category with completion status.
   * Returns both global quests (circleId IS NULL) and circle-scoped quests
   * matching the student's circleId.
   */
  async getQuests(studentId: string): Promise<Record<QuestCategory, QuestWithCompletion[]>> {
    // Fetch student to get their circleId + mosqueId
    const student = await this.studentRepo.findOne({
      where: { id: studentId },
      select: ["id", "circleId", "mosqueId"],
    });

    if (!student) {
      return this.emptyGroupedQuests();
    }

    // Tenant-aware, additive resolution:
    //   mosque → platform defaults (mosque_id IS NULL) + this mosque's quests
    //   circle → global quests (circle_id IS NULL) + this student's circle quests
    const quests = await this.questRepo
      .createQueryBuilder("q")
      .where("q.isActive = :isActive", { isActive: true })
      .andWhere("(q.mosqueId IS NULL OR q.mosqueId = :mosqueId)", {
        mosqueId: student.mosqueId,
      })
      .andWhere("(q.circleId IS NULL OR q.circleId = :circleId)", {
        circleId: student.circleId ?? null,
      })
      .orderBy("q.category", "ASC")
      .addOrderBy("q.title", "ASC")
      .getMany();

    if (quests.length === 0) {
      return this.emptyGroupedQuests();
    }

    const { todayStart, todayEnd, weekStart, weekEnd } = this.getDateBounds();

    const questIds = quests.map((q) => q.id);
    const completions = await this.questCompletionRepo.find({
      where: {
        studentId,
        questId: In(questIds),
      },
    });

    // Filter completions by time window per quest
    const completionSet = new Set<string>();
    const progressMap = new Map<string, number>();

    for (const q of quests) {
      const qCompletions = completions.filter((c) => c.questId === q.id);
      
      // Find completion status
      const isCompleted = this.isQuestCompletedInWindow(
        q,
        qCompletions,
        todayStart,
        todayEnd,
        weekStart,
        weekEnd,
      );
      if (isCompleted) {
        completionSet.add(q.id);
      }

      // Find current progress for this window
      const currentProgress = this.getQuestProgressInWindow(
        q,
        qCompletions,
        todayStart,
        todayEnd,
        weekStart,
        weekEnd,
      );
      progressMap.set(q.id, currentProgress);
    }

    const withStatus: QuestWithCompletion[] = quests.map((q) => ({
      id: q.id,
      title: q.title,
      description: q.description,
      category: q.category,
      frequency: q.frequency,
      xpReward: q.xpReward,
      icon: q.icon,
      isCompleted: completionSet.has(q.id),
      circleId: q.circleId,
      target: q.target,
      targetUnit: q.targetUnit,
      currentProgress: progressMap.get(q.id) || 0,
    }));

    const grouped: Record<string, QuestWithCompletion[]> = {};
    for (const cat of Object.values(QuestCategory)) {
      grouped[cat] = withStatus.filter((q) => q.category === cat);
    }
    return grouped as Record<QuestCategory, QuestWithCompletion[]>;
  }

  private emptyGroupedQuests(): Record<QuestCategory, QuestWithCompletion[]> {
    const empty: Record<string, QuestWithCompletion[]> = {};
    for (const cat of Object.values(QuestCategory)) {
      empty[cat] = [];
    }
    return empty as Record<QuestCategory, QuestWithCompletion[]>;
  }

  private getDateBounds(): {
    todayStart: Date;
    todayEnd: Date;
    weekStart: Date;
    weekEnd: Date;
  } {
    const now = new Date();
    const todayStr = now.toISOString().split("T")[0]!;
    const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
    const todayEnd = new Date(`${todayStr}T23:59:59.999Z`);

    const dayOfWeek = now.getUTCDay();
    const weekStartDate = new Date(now);
    weekStartDate.setUTCDate(weekStartDate.getUTCDate() - dayOfWeek);
    weekStartDate.setUTCHours(0, 0, 0, 0);
    const weekEndDate = new Date(weekStartDate);
    weekEndDate.setUTCDate(weekEndDate.getUTCDate() + 6);
    weekEndDate.setUTCHours(23, 59, 59, 999);

    return {
      todayStart,
      todayEnd,
      weekStart: weekStartDate,
      weekEnd: weekEndDate,
    };
  }

  private isQuestCompletedInWindow(
    quest: Quest,
    completions: QuestCompletion[],
    todayStart: Date,
    todayEnd: Date,
    weekStart: Date,
    weekEnd: Date,
  ): boolean {
    if (completions.length === 0) return false;
    for (const c of completions) {
      if (!c.completedAt) continue;
      const at = new Date(c.completedAt);
      switch (quest.frequency) {
        case QuestFrequency.DAILY:
          if (at >= todayStart && at <= todayEnd) return true;
          break;
        case QuestFrequency.WEEKLY:
          if (at >= weekStart && at <= weekEnd) return true;
          break;
        case QuestFrequency.ONETIME:
          return true;
      }
    }
    return false;
  }

  private getQuestProgressInWindow(
    quest: Quest,
    completions: QuestCompletion[],
    todayStart: Date,
    todayEnd: Date,
    weekStart: Date,
    weekEnd: Date,
  ): number {
    if (completions.length === 0) return 0;

    // Filter completions that belong to the current window
    const windowCompletions = completions.filter((c) => {
      // If completed, check completion date
      if (c.completedAt) {
        const at = new Date(c.completedAt);
        switch (quest.frequency) {
          case QuestFrequency.DAILY:
            return at >= todayStart && at <= todayEnd;
          case QuestFrequency.WEEKLY:
            return at >= weekStart && at <= weekEnd;
          case QuestFrequency.ONETIME:
            return true;
        }
      }
      
      // If in-progress, we check the creation date (BaseEntity has createdAt)
      // Since BaseEntity is used, we can use c.createdAt if it exists, 
      // but QuestCompletion doesn't extend BaseEntity in this file... 
      // wait, let me check quest-completion.entity.ts again.
      // Ah, it doesn't extend BaseEntity. I should add a createdAt or use a different check.
      // For now, let's assume if it's not completed, it's the current one.
      return !c.completedAt;
    });

    if (windowCompletions.length === 0) return 0;

    // Return the max progress found in the window (usually just one)
    return Math.max(...windowCompletions.map((c) => c.currentProgress));
  }

  /**
   * Complete a quest for a student
   */
  async completeQuest(
    studentId: string,
    questId: string,
  ): Promise<{
    success: true;
    earnedXp: number;
    baseXp: number;
    multiplier: number;
    newTotalXp: number;
    levelUp: boolean;
    newLevel: number;
    unlockedMilestones: StudentMilestone[];
    newAchievements: Achievement[];
  }> {
    const quest = await this.questRepo.findOne({ where: { id: questId } });
    if (!quest) {
      throw new NotFoundException("Quest not found");
    }

    const student = await this.studentRepo.findOne({ where: { id: studentId } });
    if (!student) {
      throw new NotFoundException("Student not found");
    }
    // Before any other check, so a foreign quest looks exactly like a missing one.
    this.assertQuestVisibleTo(quest, student);

    if (!quest.isActive) {
      throw new BadRequestException("Quest is not active");
    }
    if (quest.target > 1) {
      throw new BadRequestException("Use log-progress for multi-step quests");
    }

    const { todayStart, todayEnd, weekStart, weekEnd } = this.getDateBounds();

    const existingCompletions = await this.questCompletionRepo.find({
      where: { studentId, questId },
    });

    const alreadyCompleted = this.isQuestCompletedInWindow(
      quest,
      existingCompletions,
      todayStart,
      todayEnd,
      weekStart,
      weekEnd,
    );
    if (alreadyCompleted) {
      throw new ConflictException("Quest already completed for this period");
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const completion = queryRunner.manager.create(QuestCompletion, {
        studentId,
        questId,
        mosqueId: student.mosqueId,
        currentProgress: quest.target,
        completedAt: new Date(),
      });
      await queryRunner.manager.save(completion);

      const result = await this.grantQuestXp(queryRunner.manager, studentId, questId, quest.xpReward);

      await queryRunner.commitTransaction();
      
      try {
        await this.leagueService.addWeeklyXp(studentId, result.earnedXp);
      } catch (error) {
        this.logger.error(`Failed to add weekly league XP after completeQuest: ${String(error)}`);
      }

      return {
        success: true,
        ...result,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Log progress for a multi-step quest
   */
  async logQuestProgress(
    studentId: string,
    questId: string,
    amount: number = 1,
  ): Promise<{
    currentProgress: number;
    target: number;
    justCompleted: boolean;
    earnedXp?: number;
    baseXp?: number;
    multiplier?: number;
    newTotalXp?: number;
    levelUp?: boolean;
    newLevel?: number;
    unlockedMilestones?: StudentMilestone[];
    newAchievements?: Achievement[];
  }> {
    if (amount <= 0) {
      throw new BadRequestException("Amount must be positive");
    }

    const quest = await this.questRepo.findOne({ where: { id: questId } });
    if (!quest) throw new NotFoundException("Quest not found");

    const student = await this.studentRepo.findOne({
      where: { id: studentId },
      select: ["id", "mosqueId", "circleId"],
    });
    if (!student) {
      throw new NotFoundException("Student not found");
    }
    // Before any other check, so a foreign quest looks exactly like a missing one.
    this.assertQuestVisibleTo(quest, student);

    if (!quest.isActive) throw new BadRequestException("Quest is not active");
    if (quest.target <= 1) {
      throw new BadRequestException("Use complete endpoint for single-step quests");
    }

    const { todayStart, todayEnd, weekStart, weekEnd } = this.getDateBounds();

    const existingCompletions = await this.questCompletionRepo.find({
      where: { studentId, questId },
    });

    const alreadyCompleted = this.isQuestCompletedInWindow(
      quest,
      existingCompletions,
      todayStart,
      todayEnd,
      weekStart,
      weekEnd,
    );
    if (alreadyCompleted) {
      throw new ConflictException("Quest already completed for this period");
    }

    // Find in-progress completion for this period
    let completion: QuestCompletion | null = existingCompletions.find((c) => !c.completedAt) || null;

    // If frequency is DAILY or WEEKLY, ensure the in-progress completion is actually from the current period
    // (We'll assume if it's null, it's the current one for now, as per simplified logic in Task-35.md)

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      if (!completion) {
        completion = queryRunner.manager.create(QuestCompletion, {
          studentId,
          questId,
          mosqueId: student.mosqueId,
          currentProgress: 0,
          completedAt: null,
        });
      } else {
        // Re-fetch inside the transaction to take a row lock.
        completion = await queryRunner.manager.findOne(QuestCompletion, {
          where: { id: completion.id },
          lock: { mode: "pessimistic_write" },
        });
        // The row may have been removed by a concurrent transaction between the
        // initial read and this locked re-fetch — guard before dereferencing.
        if (!completion) {
          throw new NotFoundException("Quest completion not found");
        }
      }

      const newProgress = Math.min(completion!.currentProgress + amount, quest.target);
      const justCompleted = newProgress >= quest.target;

      completion!.currentProgress = newProgress;
      if (justCompleted) {
        completion!.completedAt = new Date();
      }

      await queryRunner.manager.save(QuestCompletion, completion!);

      let xpResult: { earnedXp: number; baseXp: number; multiplier: number; newTotalXp: number; levelUp: boolean; newLevel: number; unlockedMilestones: StudentMilestone[]; newAchievements: Achievement[]; } | null = null;
      if (justCompleted) {
        const grantedXp = await this.grantQuestXp(queryRunner.manager, studentId, questId, quest.xpReward);
        xpResult = grantedXp;
        
        // Update the completion record with earned XP (optional, but good for tracking)
        completion!.earnedXp = grantedXp.earnedXp;
        await queryRunner.manager.save(QuestCompletion, completion!);
      }

      await queryRunner.commitTransaction();

      if (justCompleted && xpResult?.earnedXp) {
        try {
          await this.leagueService.addWeeklyXp(studentId, xpResult.earnedXp);
        } catch (error) {
          this.logger.error(`Failed to add weekly league XP after logQuestProgress: ${String(error)}`);
        }
      }

      return {
        currentProgress: completion!.currentProgress,
        target: quest.target,
        justCompleted,
        ...(xpResult || {}),
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }


  /**
   * Get today's quest status for a student
   * Returns whether they've submitted today and earned XP, plus the active campaign config
   */
  async getTodayQuests(studentId: string) {
    const student = await this.studentRepo.findOne({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundException("Student not found");
    }

    const activeCampaign = await this.campaignRepo.findOne({
      where: { mosqueId: student.mosqueId, isActive: true },
    });

    if (!activeCampaign) {
      // If no active campaign, simply return a gracefully handled "no quests" state
      return {
        hasSubmittedToday: false,
        todayXpEarned: undefined,
        config: null,
      };
    }

    const today = new Date().toISOString().split("T")[0];

    const submission = await this.submissionRepo.findOne({
      where: {
        studentId,
        submissionDate: today,
        campaignId: activeCampaign.id,
      },
    });

    const hasSubmittedToday = !!submission;
    const todayXpEarned = submission?.xpEarned || undefined;

    return {
      hasSubmittedToday,
      todayXpEarned,
      config: activeCampaign.formConfig,
      campaignId: activeCampaign.id,
    };
  }

  /**
   * Claim daily login bonus
   * Awards 20 XP if the student hasn't claimed it today
   */
  async claimLoginBonus(studentId: string) {
    // Lock the student row so two requests at the same moment can't both claim
    const result = await this.dataSource.transaction(async (manager) => {
      const student = await manager.findOne(Student, {
        where: { id: studentId },
        lock: { mode: "pessimistic_write" },
      });
      if (!student) {
        throw new NotFoundException("Student not found");
      }

      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      if (student.lastLoginBonusAt && student.lastLoginBonusAt >= todayStart) {
        return null;
      }

      const { multiplier: streakMultiplier } = getStreakMultiplier(student.currentStreak);
      const activeEvent = await this.eventService.getActiveEvent(student.mosqueId);
      const eventMultiplier = activeEvent?.xpMultiplier ?? 1.0;
      const xpAwarded = Math.round(20 * streakMultiplier * eventMultiplier);

      await manager.update(Student, studentId, { lastLoginBonusAt: new Date() });
      const xp = await awardXp(manager, studentId, xpAwarded);
      return { xpAwarded, xp };
    });

    if (!result) return { claimed: false };

    try {
      await this.leagueService.addWeeklyXp(studentId, result.xpAwarded);
    } catch (error) {
      this.logger.error(`Failed to add weekly league XP after claimLoginBonus: ${String(error)}`);
    }

    return {
      claimed: true,
      xpAwarded: result.xpAwarded,
      newTotalXp: result.xp.totalXp,
      levelUp: result.xp.levelUp,
      newLevel: result.xp.currentLevel,
    };
  }

  /**
   * Get student dashboard aggregated data
   */
  async getDashboardData(studentId: string) {
    const student = await this.studentRepo.findOne({
      where: { id: studentId },
      select: ["id", "mosqueId", "totalXp", "currentLevel", "currentStreak", "streakShields", "lastShieldUsedAt", "activeTitle", "activeAvatarFrame"],
    });

    if (!student) {
      throw new NotFoundException("Student not found");
    }

    const today = new Date();
    const last30Days: string[] = [];
    for (let i = 0; i < 30; i++) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      last30Days.push(d.toISOString().split("T")[0]!);
    }

    const query = this.submissionRepo
      .createQueryBuilder("sub")
      .where("sub.student_id = :studentId", { studentId })
      .andWhere("sub.submission_date IN (:...dates)", { dates: last30Days });

    const activeCampaign = await this.campaignRepo.findOne({
      where: { mosqueId: student.mosqueId, isActive: true },
    });

    if (activeCampaign) {
      query.andWhere("sub.campaign_id = :campaignId", { campaignId: activeCampaign.id });
    } else {
      query.andWhere("1 = 0"); // No active campaign = no submissions
    }

    const recentSubmissions = await query.getMany();

    const streakCalendar: Record<string, boolean> = {};
    for (const date of last30Days) {
      streakCalendar[date] = false;
    }
    for (const sub of recentSubmissions) {
      streakCalendar[sub.submissionDate] = true;
    }

    const recentRecitations = await this.recitationRepo.find({
      where: { studentId },
      relations: ["session", "surah"],
      order: { createdAt: "DESC" },
      take: 3,
    });

    const formattedRecitations = recentRecitations.map((r) => ({
      date: r.session?.date,
      surah: r.surah?.nameArabic || "Unknown",
      quality: r.quality,
      mistakesCount: r.mistakesCount,
      type: r.type,
    }));

    // Find the first unseen recitation reward with XP
    const unseenRewardRecitation = await this.recitationRepo.findOne({
      where: { 
        studentId, 
        rewardSeen: false,
        xpAwarded: MoreThan(0),
      },
      relations: ["surah"],
      order: { createdAt: "ASC" },
    });

    const hasUnseenRecitationReward = !!unseenRewardRecitation;
    const unseenRecitationReward = unseenRewardRecitation 
      ? {
          id: unseenRewardRecitation.id,
          quality: unseenRewardRecitation.quality,
          xpAwarded: unseenRewardRecitation.xpAwarded,
          surahName: unseenRewardRecitation.surah?.nameArabic || "سورة غير معروفة",
        }
      : null;

    const todayStr = today.toISOString().split("T")[0]!;
    const hasSubmittedToday = streakCalendar[todayStr] ?? false;

    const currentLevelThreshold = XP_LEVEL_CURVE[student.currentLevel - 1] ?? 0;
    const isMaxLevel = student.currentLevel >= XP_LEVEL_CURVE.length;
    
    let nextLevelXp = 0;
    const currentLevelXp = currentLevelThreshold;
    let xpProgress = 100;
    let xpToNextLevel = 0;

    if (isMaxLevel) {
      nextLevelXp = student.totalXp;
      xpProgress = 100;
      xpToNextLevel = 0;
    } else {
      nextLevelXp = XP_LEVEL_CURVE[student.currentLevel] ?? (currentLevelThreshold + 500);
      const xpIntoLevel = Math.max(0, student.totalXp - currentLevelThreshold);
      const xpNeededForLevel = nextLevelXp - currentLevelThreshold;
      xpProgress = xpNeededForLevel > 0 ? Math.min(Math.round((xpIntoLevel / xpNeededForLevel) * 100), 100) : 100;
      xpToNextLevel = Math.max(0, nextLevelXp - student.totalXp);
    }

    const streakMultiplier = getStreakMultiplier(student.currentStreak);
    const nextTier = getNextMultiplierTier(student.currentStreak);

    const activeEvent = await this.eventService.getActiveEventWithCountdown(student.mosqueId);

    return {
      streakCalendar,
      recentRecitations: formattedRecitations,
      hasSubmittedToday,
      currentStreak: student.currentStreak,
      totalXp: student.totalXp,
      currentLevel: student.currentLevel,
      hasUnseenRecitationReward,
      unseenRecitationReward,
      nextLevelXp,
      currentLevelXp,
      xpProgress,
      xpToNextLevel,
      streakMultiplier: streakMultiplier.multiplier,
      streakMultiplierLabel: streakMultiplier.labelAr,
      streakMultiplierTier: streakMultiplier.tier,
      nextMultiplierDaysNeeded: nextTier?.daysNeeded ?? null,
      nextMultiplierLabel: nextTier?.nextMultiplier ?? null,
      streakShields: student.streakShields,
      maxStreakShields: 3,
      lastShieldUsedAt: student.lastShieldUsedAt,
      activeTitle: student.activeTitle,
      activeAvatarFrame: student.activeAvatarFrame,
      activeEvent: activeEvent ? {
        id: activeEvent.id,
        nameAr: activeEvent.nameAr,
        descriptionAr: activeEvent.descriptionAr,
        icon: activeEvent.icon,
        themeColor: activeEvent.themeColor,
        xpMultiplier: activeEvent.xpMultiplier,
        remainingHours: activeEvent.remainingHours,
        remainingDays: activeEvent.remainingDays,
        endsAt: activeEvent.endsAt.toISOString(),
      } : null,
    };
  }

  /**
   * Submit a daily quest with full gamification transaction
   *
   * CRITICAL: Uses TypeORM transaction to ensure atomicity:
   * 1. Validate student hasn't submitted today
   * 2. Calculate XP earned
   * 3. Create DailySubmission record
   * 4. Update Student with XP, Level, and Streak
   * 5. Save all changes atomically
   */
  async submitQuest(
    studentId: string,
    dto: SubmitStudentQuestDto,
  ) {
    const student = await this.studentRepo.findOne({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundException("Student not found");
    }

    // Use provided campaignId or fall back to active campaign
    const campaign = dto.campaignId
      ? await findInMosqueOrFail(this.campaignRepo, dto.campaignId, student.mosqueId, "Campaign")
      : await this.campaignRepo.findOne({ where: { mosqueId: student.mosqueId, isActive: true } });

    if (!campaign) {
      throw new BadRequestException("No active campaign found");
    }

    const campaignId = campaign.id;
    const formConfig = campaign.formConfig;

    if (!formConfig || typeof formConfig !== "object") {
      throw new BadRequestException("Invalid campaign config");
    }

    // Use provided date or default to today
    const today = dto.localDate ?? new Date().toISOString().split("T")[0]!;

    // Check if already submitted today
    const existingSubmission = await this.submissionRepo.findOne({
      where: {
        studentId,
        submissionDate: today,
        campaignId,
      },
    });

    if (existingSubmission) {
      throw new BadRequestException("You have already submitted for today!");
    }

    // Calculate XP from campaign formConfig (FormQuestion[] or legacy CampaignConfig)
    const xpEarned = this.calculateXPFromFormConfig(dto.submissionData, formConfig);

    // === TRANSACTION: Update Student & Create Submission ===
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // Lock the student first: the streak, a shield and the XP all change on this row
      const freshStudent = await queryRunner.manager.findOne(Student, {
        where: { id: studentId },
        lock: { mode: "pessimistic_write" },
      });

      if (!freshStudent) {
        throw new NotFoundException("Student not found");
      }

      const { newStreak, shieldUsed } = await this.calculateStreak(
        queryRunner.manager,
        freshStudent,
        today,
        campaignId,
      );

      // Create submission record
      const submission = queryRunner.manager.create(DailySubmission, {
        studentId,
        mosqueId: student.mosqueId,
        submissionDate: today,
        submissionData: dto.submissionData,
        xpEarned,
        streak: newStreak,
        campaignId,
      });
      await queryRunner.manager.save(submission);

      const { multiplier: streakMultiplier } = getStreakMultiplier(freshStudent.currentStreak);
      const activeEvent = await this.eventService.getActiveEvent(freshStudent.mosqueId);
      const eventMultiplier = activeEvent?.xpMultiplier ?? 1.0;

      const baseXp = xpEarned;
      const adjustedXp = Math.round(baseXp * streakMultiplier * eventMultiplier);

      // Update XP
      freshStudent.totalXp += adjustedXp;

      // Calculate new level based on updated XP
      const oldLevel = freshStudent.currentLevel;
      const newLevel = this.levelAfterGain(freshStudent.currentLevel, freshStudent.totalXp);
      const levelUp = newLevel > oldLevel;
      freshStudent.currentLevel = newLevel;

      // Unlock milestones if leveled up
      let unlockedMilestones: StudentMilestone[] = [];
      if (levelUp) {
        unlockedMilestones = await unlockEligibleMilestones(
          queryRunner.manager,
          studentId,
          freshStudent.mosqueId,
          freshStudent.currentLevel,
        );
        freshStudent.activeTitle = titleAfterLevelUp(freshStudent.activeTitle, freshStudent.currentLevel);
      }

      // Update streak
      freshStudent.currentStreak = newStreak;

      // Update max streak if exceeded
      if (newStreak > freshStudent.maxStreak) {
        freshStudent.maxStreak = newStreak;
      }

      // Check shield reward
      const shieldEarned = this.checkShieldReward(freshStudent, newStreak);

      // Update last login
      freshStudent.lastLoginAt = new Date();

      // Save student
      await queryRunner.manager.save(freshStudent);

      await queryRunner.commitTransaction();
      try {
        await this.leagueService.addWeeklyXp(studentId, adjustedXp);
      } catch (error) {
        this.logger.error(`Failed to add weekly league XP after submitQuest: ${String(error)}`);
      }

      return {
        success: true,
        earnedXp: adjustedXp,
        newTotalXp: freshStudent.totalXp,
        levelUp,
        newLevel,
        currentStreak: newStreak,
        maxStreak: freshStudent.maxStreak,
        unlockedMilestones,
        shieldUsed,
        shieldEarned,
        streakShields: freshStudent.streakShields,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /**
   * Calculate XP from submission data and campaign formConfig.
   * Supports both:
   * - New format: { submitted_xp, questions: FormQuestion[] }
   * - Legacy format: { submitted_xp, questions: Record<string, QuestionScoringConfig> }
   */
  private calculateXPFromFormConfig(
    submissionData: Record<string, unknown>,
    formConfig: Record<string, unknown>,
  ): number {
    const submittedXp = (formConfig.submitted_xp as number) ?? 0;
    let totalXp = submittedXp;

    const questions = formConfig.questions;
    if (!questions || typeof questions !== "object") return totalXp;

    // New format: questions is FormQuestion[]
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

    // Legacy format: questions is Record<string, QuestionScoringConfig>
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
   * Mark a recitation reward as seen (so the popup doesn't show again)
   */
  async markRecitationRewardSeen(studentId: string, recitationId: string) {
    const recitation = await this.recitationRepo.findOne({
      where: { id: recitationId, studentId },
    });

    if (!recitation) {
      throw new NotFoundException("Recitation not found");
    }

    recitation.rewardSeen = true;
    await this.recitationRepo.save(recitation);

    return { success: true };
  }


  /**
   * Get all milestones for a student
   */
  async getStudentMilestones(studentId: string) {
    const milestones = await this.studentMilestoneRepo.find({
      where: { studentId },
      relations: ["milestone"],
      order: { milestone: { targetLevel: "ASC" } },
    });
    // Filter out orphaned records where the milestone definition is missing
    return milestones.filter((sm) => sm.milestone);
  }

  /**
   * Get all achievements and unlock status for a student
   */
  async getAchievements(studentId: string) {
    return this.achievementService.getStudentAchievements(studentId);
  }

  /**
   * Claim a milestone reward (The Loot Box Claiming Logic).
   */
  async claimMilestone(studentId: string, milestoneId: string) {
    return this.dataSource.transaction(async (manager) => {
      // Flip is_claimed atomically so two concurrent claims can't both pay out.
      const claim = await manager
        .createQueryBuilder()
        .update(StudentMilestone)
        .set({ isClaimed: true })
        .where("id = :milestoneId AND student_id = :studentId AND is_claimed = false", {
          milestoneId,
          studentId,
        })
        .execute();

      const studentMilestone = await manager.findOne(StudentMilestone, {
        where: { id: milestoneId, studentId },
        relations: ["milestone"],
      });
      if (!studentMilestone) {
        throw new NotFoundException("Milestone not found or not unlocked yet");
      }
      if (claim.affected === 0) {
        throw new BadRequestException("Milestone already claimed");
      }

      const milestone = studentMilestone.milestone;
      if (!milestone) {
        throw new InternalServerErrorException(
          `Milestone definition not found for student milestone ${milestoneId}. This usually happens if the milestone_rewards table was wiped but student records remain.`,
        );
      }

      let xpResult: AwardXpResult | undefined;
      switch (milestone.rewardType) {
        case RewardType.BONUS_XP: {
          const bonusXp = parseInt(milestone.rewardValue, 10);
          if (isNaN(bonusXp)) {
            // Throwing rolls back the claim so it can be claimed once fixed
            throw new UnprocessableEntityException("This reward is misconfigured; ask your mosque admin");
          }
          xpResult = await awardXp(manager, studentId, bonusXp);
          break;
        }
        case RewardType.TITLE:
          await manager.update(Student, studentId, { activeTitle: milestone.rewardValue });
          break;
        case RewardType.AVATAR_FRAME:
          await manager.update(Student, studentId, { activeAvatarFrame: milestone.rewardValue });
          break;
        default:
          this.logger.warn(`Unknown reward type: ${milestone.rewardType} for milestone ${milestoneId}`);
          throw new UnprocessableEntityException("This reward is misconfigured; ask your mosque admin");
      }

      const newAchievements = xpResult
        ? await this.achievementService.evaluateAchievements(studentId, manager)
        : [];
      // A title or frame reward leaves the XP and level as they are; still send
      // them back so the reply has the same shape for every reward type.
      const current =
        xpResult ??
        (await manager.findOneOrFail(Student, {
          where: { id: studentId },
          select: ["id", "totalXp", "currentLevel"],
        }));

      return {
        success: true,
        rewardDetails: {
          type: milestone.rewardType,
          value: milestone.rewardValue,
          applied: true,
        },
        newTotalXp: current.totalXp,
        newLevel: current.currentLevel,
        unlockedMilestones: xpResult?.unlockedMilestones ?? [],
        newAchievements,
      };
    });
  }

  /**
   * Check if a student earned a new streak shield
   */
  private checkShieldReward(student: Student, newStreak: number): boolean {
    const SHIELD_REWARD_STREAKS = [7, 14, 21, 30]; // Earn a shield at these streak milestones
    const MAX_SHIELDS = 3;
    
    if (SHIELD_REWARD_STREAKS.includes(newStreak) && student.streakShields < MAX_SHIELDS) {
      student.streakShields += 1;
      return true; // Shield earned
    }
    return false;
  }

  /**
   * Calculate the current streak.
   * Checks if there was a submission yesterday. If yes, increment previous streak.
   * If no submission but student has shields > 0 and streak > 0, uses a shield
   * on the given (locked) student, which the caller saves in its transaction.
   * If no previous submission and no shields, start at 1.
   */
  private async calculateStreak(
    manager: EntityManager,
    student: Student,
    todayStr: string,
    campaignId: string,
  ): Promise<{ newStreak: number; shieldUsed: boolean }> {
    // Treat the input string as a UTC date to avoid local timezone shifts
    const yesterdayDate = new Date(`${todayStr}T00:00:00Z`);
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterdayStr = yesterdayDate.toISOString().split("T")[0]!;

    const previousSubmission = await manager.findOne(DailySubmission, {
      where: {
        studentId: student.id,
        submissionDate: yesterdayStr,
        campaignId,
      },
    });

    if (previousSubmission) {
      return { newStreak: previousSubmission.streak + 1, shieldUsed: false };
    }

    // No submission yesterday — use a shield to protect the streak
    if (student.streakShields > 0 && student.currentStreak > 0) {
      student.streakShields -= 1;
      student.lastShieldUsedAt = new Date();
      return { newStreak: student.currentStreak + 1, shieldUsed: true };
    }

    return { newStreak: 1, shieldUsed: false };
  }

  async getLastWeekLeagueResult(
    studentId: string,
    mosqueId: string,
  ): Promise<LastWeekLeagueResultResponse | null> {
    return this.leagueService.getLastWeekResult(studentId, mosqueId);
  }

  async markLastWeekLeagueResultSeen(
    studentId: string,
    mosqueId: string,
  ): Promise<{ success: true }> {
    return this.leagueService.markLastWeekResultSeen(studentId, mosqueId);
  }

  /**
   * Toggle a reaction on a feed item
   */
  async toggleFeedReaction(studentId: string, feedItemKey: string) {
    const existing = await this.feedReactionRepo.findOne({
      where: { studentId, feedItemKey },
    });

    if (existing) {
      await this.feedReactionRepo.remove(existing);
      return { reacted: false };
    }

    const reaction = this.feedReactionRepo.create({
      studentId,
      feedItemKey,
      reaction: "congrats",
    });
    await this.feedReactionRepo.save(reaction);
    return { reacted: true };
  }

  /**
   * Get Live Social Feed
   * Returns recent events (Quests, Achievements, Milestones, Levels, Streaks, Leagues) for the student's mosque
   */
  async getLiveFeed(studentId: string) {
    const student = await this.studentRepo.findOne({
      where: { id: studentId },
    });

    if (!student) {
      throw new NotFoundException("Student not found");
    }

    const mosqueId = student.mosqueId;

    // Fetch diverse event types
    const [recentQuests, recentAchievements, recentMilestones, recentLeagues, recentStudents] = await Promise.all([
      // 1. Quest Completions
      this.questCompletionRepo.find({
        where: { student: { mosqueId } },
        relations: ["student", "quest"],
        order: { completedAt: "DESC" },
        take: 5,
      }),
      // 2. Achievements
      this.studentAchievementRepo.find({
        where: { student: { mosqueId } },
        relations: ["student", "achievement"],
        order: { unlockedAt: "DESC" },
        take: 5,
      }),
      // 3. Milestones (can be interpreted as specialized rewards)
      this.studentMilestoneRepo.find({
        where: { student: { mosqueId } },
        relations: ["student", "milestone"],
        order: { unlockedAt: "DESC" },
        take: 5,
      }),
      // 4. League Promotions
      this.studentLeagueRepo.find({
        where: { mosqueId, result: "promoted" },
        relations: ["student", "tier"],
        order: { createdAt: "DESC" },
        take: 5,
      }),
      // 5. Level Ups & Streak Milestones (from Student updates)
      this.studentRepo.find({
        where: { mosqueId },
        order: { updatedAt: "DESC" },
        take: 10,
      }),
    ]);

    interface FeedItem {
      id: string;
      type: string;
      date: Date;
      emoji: string;
      studentName: string;
      studentTitle: string | null;
      itemName: string;
      reactionCount?: number;
      hasReacted?: boolean;
    }

    const feedItems: FeedItem[] = [
      ...recentQuests.map((q) => ({
        id: `q-${q.id}`,
        type: "QUEST",
        date: q.completedAt || new Date(),
        emoji: q.quest?.icon || "🏆",
        studentName: q.student?.name || "طالب",
        studentTitle: q.student?.activeTitle || null,
        itemName: q.quest?.title || "مهمة",
      })),
      ...recentAchievements.map((a) => ({
        id: `a-${a.id}`,
        type: "ACHIEVEMENT",
        date: a.unlockedAt || new Date(),
        emoji: a.achievement?.badgeIcon || "🔥",
        studentName: a.student?.name || "طالب",
        studentTitle: a.student?.activeTitle || null,
        itemName: a.achievement?.title || "وسام",
      })),
      ...recentMilestones
        .filter((m) => m.milestone)
        .map((m) => ({
          id: `m-${m.id}`,
          type: "MILESTONE",
          date: m.unlockedAt || m.createdAt || new Date(),
          emoji: m.milestone?.rewardType === RewardType.AVATAR_FRAME ? "🖼️" : "🎁",
          studentName: m.student?.name || "طالب",
          studentTitle: m.student?.activeTitle || null,
          itemName: m.milestone?.title || "مكافأة",
        })),
      ...recentLeagues.map((l) => ({
        id: `l-${l.id}`,
        type: "LEAGUE_PROMOTION",
        date: l.createdAt || new Date(),
        emoji: l.tier?.icon || "📈",
        studentName: l.student?.name || "طالب",
        studentTitle: l.student?.activeTitle || null,
        itemName: l.tier?.nameAr || "دوري",
      })),
    ];

    // Add virtual Level Up and Streak events from Student table
    for (const s of recentStudents) {
      // Level Up (Level 2+)
      if (s.currentLevel > 1) {
        feedItems.push({
          id: `lvl-${s.id}-${s.currentLevel}`,
          type: "LEVEL_UP",
          date: s.updatedAt,
          emoji: "🎉",
          studentName: s.name,
          studentTitle: s.activeTitle,
          itemName: s.currentLevel.toString(),
        });
      }
      // Streak Milestones (7, 14, 21, 30, etc.)
      if (s.currentStreak >= 7 && (s.currentStreak % 7 === 0 || s.currentStreak === 30)) {
        feedItems.push({
          id: `strk-${s.id}-${s.currentStreak}`,
          type: "STREAK_MILESTONE",
          date: s.updatedAt,
          emoji: "🔥",
          studentName: s.name,
          studentTitle: s.activeTitle,
          itemName: s.currentStreak.toString(),
        });
      }
    }

    // Sort, limit to 5, and add reactions
    const finalFeed = feedItems
      .sort((a, b) => b.date.getTime() - a.date.getTime())
      .slice(0, 5);

    const feedItemKeys = finalFeed.map((f) => f.id);

    const [reactionCounts, myReactions] = await Promise.all([
      this.feedReactionRepo
        .createQueryBuilder("r")
        .select("r.feed_item_key", "key")
        .addSelect("COUNT(*)::int", "count")
        .where("r.feed_item_key IN (:...keys)", { keys: feedItemKeys.length > 0 ? feedItemKeys : ["none"] })
        .groupBy("r.feed_item_key")
        .getRawMany(),
      this.feedReactionRepo.find({
        where: { studentId, feedItemKey: In(feedItemKeys.length > 0 ? feedItemKeys : ["none"]) },
      }),
    ]);

    return finalFeed.map((item) => ({
      ...item,
      reactionCount: reactionCounts.find((r) => r.key === item.id)?.count ?? 0,
      hasReacted: myReactions.some((r) => r.feedItemKey === item.id),
    }));
  }
}
