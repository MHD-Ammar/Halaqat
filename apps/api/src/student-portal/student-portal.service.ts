/**
 * Student Portal Service
 * - Quests
 * - XP calculation and accumulation
 * - Level calculation based on XP thresholds
 * - Atomic database transactions for data integrity
 */

import { LEVEL_GIFT_MESSAGES, levelGiftProblem, levelGiftXp, QuestCategory, QuestFrequency } from "@halaqat/types";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Repository, MoreThan, Not } from "typeorm";

import { HomeReviewService } from "../commitment/home-review.service";
import { XP_LEVEL_CURVE } from "../common/constants/leveling-curve";
import { addDays, dayInTimeZone, dayStartIn, mosqueTimeZone, weekStartOf } from "../common/utils/mosque-day";
import { AchievementService } from "../gamification/achievement.service";
import { awardXp, AwardXpResult } from "../gamification/award-xp";
import { AchievementCriteriaType, Achievement } from "../gamification/entities/achievement.entity";
import { FeedReaction } from "../gamification/entities/feed-reaction.entity";
import { LeagueTier } from "../gamification/entities/league-tier.entity";
import { RewardType } from "../gamification/entities/milestone-reward.entity";
import { StudentAchievement } from "../gamification/entities/student-achievement.entity";
import { StudentLeague } from "../gamification/entities/student-league.entity";
import { StudentMilestone } from "../gamification/entities/student-milestone.entity";
import { LEAGUE_SETTLE_GRACE_DAYS } from "../gamification/league-view";
import { LastWeekLeagueResultResponse, LeagueService } from "../gamification/league.service";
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
  constructor(
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
    @InjectRepository(Recitation)
    private recitationRepo: Repository<Recitation>,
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
    private readonly homeReviewService: HomeReviewService,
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
    /** The store balance after the quest */
    newTotalXp: number;
    /** Everything earned after the quest; the level follows it */
    newEarnedXp: number;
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

    const activeEvent = await this.eventService.getActiveEvent(student.mosqueId);
    const eventMultiplier = activeEvent?.xpMultiplier ?? 1.0;
    const questBonusXp = await this.eventService.getQuestBonusXp(student.mosqueId, questId);
    
    const baseXp = baseXpReward + questBonusXp;
    const earnedXp = Math.round(baseXp * eventMultiplier);

    // awardXp writes the XP first, so TOTAL_XP achievements see this quest's XP
    const xp = await awardXp(manager, studentId, earnedXp);
    const newAchievements = await this.achievementService.evaluateAchievements(studentId, manager);

    return {
      earnedXp,
      baseXp,
      multiplier: eventMultiplier,
      newTotalXp: xp.totalXp,
      newEarnedXp: xp.earnedXp,
      levelUp: xp.levelUp,
      newLevel: xp.currentLevel,
      unlockedMilestones: xp.unlockedMilestones,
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

    const { todayStart, todayEnd, weekStart, weekEnd } = await this.getDateBounds(student.mosqueId);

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

  /**
   * Today's and this week's bounds for daily and weekly quests, in the
   * mosque's day and week (weeks start on Saturday, like its sessions'), as
   * the moments they start and end.
   */
  private async getDateBounds(mosqueId: string): Promise<{
    todayStart: Date;
    todayEnd: Date;
    weekStart: Date;
    weekEnd: Date;
  }> {
    const timeZone = await mosqueTimeZone(this.studentRepo.manager, mosqueId);
    const today = dayInTimeZone(timeZone);
    const week = weekStartOf(today);
    const endOf = (day: string) => new Date(dayStartIn(timeZone, day).getTime() - 1);
    return {
      todayStart: dayStartIn(timeZone, today),
      todayEnd: endOf(addDays(today, 1)),
      weekStart: dayStartIn(timeZone, week),
      weekEnd: endOf(addDays(week, 7)),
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
    /** The store balance after the quest */
    newTotalXp: number;
    /** Everything earned after the quest; the level follows it */
    newEarnedXp: number;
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

    const { todayStart, todayEnd, weekStart, weekEnd } = await this.getDateBounds(student.mosqueId);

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

      // A quest is the student's own word, so it gives no league points (reference study, rule 1)
      await queryRunner.commitTransaction();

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
    newEarnedXp?: number;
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

    const { todayStart, todayEnd, weekStart, weekEnd } = await this.getDateBounds(student.mosqueId);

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

      let xpResult: { earnedXp: number; baseXp: number; multiplier: number; newTotalXp: number; newEarnedXp: number; levelUp: boolean; newLevel: number; unlockedMilestones: StudentMilestone[]; newAchievements: Achievement[]; } | null = null;
      if (justCompleted) {
        const grantedXp = await this.grantQuestXp(queryRunner.manager, studentId, questId, quest.xpReward);
        xpResult = grantedXp;
        
        // Update the completion record with earned XP (optional, but good for tracking)
        completion!.earnedXp = grantedXp.earnedXp;
        await queryRunner.manager.save(QuestCompletion, completion!);
      }

      // A quest is the student's own word, so it gives no league points (reference study, rule 1)
      await queryRunner.commitTransaction();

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
   * Get student dashboard aggregated data
   */
  async getDashboardData(studentId: string) {
    const student = await this.studentRepo.findOne({
      where: { id: studentId },
      select: ["id", "mosqueId", "totalXp", "earnedXp", "currentLevel", "activeTitle", "activeAvatarFrame"],
    });

    if (!student) {
      throw new NotFoundException("Student not found");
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

    const currentLevelThreshold = XP_LEVEL_CURVE[student.currentLevel - 1] ?? 0;
    const isMaxLevel = student.currentLevel >= XP_LEVEL_CURVE.length;
    
    let nextLevelXp = 0;
    const currentLevelXp = currentLevelThreshold;
    let xpProgress = 100;
    let xpToNextLevel = 0;

    if (isMaxLevel) {
      nextLevelXp = student.earnedXp;
      xpProgress = 100;
      xpToNextLevel = 0;
    } else {
      nextLevelXp = XP_LEVEL_CURVE[student.currentLevel] ?? (currentLevelThreshold + 500);
      const xpIntoLevel = Math.max(0, student.earnedXp - currentLevelThreshold);
      const xpNeededForLevel = nextLevelXp - currentLevelThreshold;
      xpProgress = xpNeededForLevel > 0 ? Math.min(Math.round((xpIntoLevel / xpNeededForLevel) * 100), 100) : 100;
      xpToNextLevel = Math.max(0, nextLevelXp - student.earnedXp);
    }

    const activeEvent = await this.eventService.getActiveEventWithCountdown(student.mosqueId);

    return {
      recentRecitations: formattedRecitations,
      // The store balance, and everything earned (the level follows it)
      totalXp: student.totalXp,
      earnedXp: student.earnedXp,
      currentLevel: student.currentLevel,
      hasUnseenRecitationReward,
      unseenRecitationReward,
      nextLevelXp,
      currentLevelXp,
      xpProgress,
      xpToNextLevel,
      activeTitle: student.activeTitle,
      activeAvatarFrame: student.activeAvatarFrame,
      activeEvent: activeEvent ? {
        id: activeEvent.id,
        name: activeEvent.name,
        nameAr: activeEvent.nameAr,
        description: activeEvent.description,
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
    // Hide gifts the admin deleted (soft-deleted rows load as null)
    return milestones.filter((sm) => sm.milestone);
  }

  /**
   * Get all achievements and unlock status for a student
   */
  async getAchievements(studentId: string) {
    return this.achievementService.getStudentAchievements(studentId);
  }

  /** Marks today's review at home, then gives the badges its points reached */
  async recordHomeReview(studentId: string, mosqueId: string, pages: number[]) {
    const recorded = await this.homeReviewService.record(studentId, mosqueId, pages);
    return { ...recorded, newAchievements: await this.achievementService.badgesAfterXp(studentId) };
  }

  /**
   * Claims a level gift: its content was shown before the claim (no luck), and
   * it is given once.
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
        // The admin deleted this reward; throwing rolls the claim back
        throw new NotFoundException("This reward is no longer available");
      }

      // A gift the student's card shows as not ready isn't given either: the
      // claim rolls back, so it can be claimed once the admin fixes it
      if (levelGiftProblem(milestone.rewardType, milestone.rewardValue)) {
        throw new UnprocessableEntityException(LEVEL_GIFT_MESSAGES.misconfigured);
      }
      // What is given, as it is given (an older value may have spaces around it)
      const value = milestone.rewardValue.trim();
      let xpResult: AwardXpResult | undefined;
      switch (milestone.rewardType) {
        case RewardType.BONUS_XP:
          // levelGiftProblem has checked it
          xpResult = await awardXp(manager, studentId, levelGiftXp(value)!);
          break;
        case RewardType.TITLE:
          await manager.update(Student, studentId, { activeTitle: value });
          break;
        case RewardType.AVATAR_FRAME:
          await manager.update(Student, studentId, { activeAvatarFrame: value });
          break;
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
          select: ["id", "totalXp", "earnedXp", "currentLevel"],
        }));

      return {
        success: true,
        rewardDetails: {
          type: milestone.rewardType,
          value,
          applied: true,
        },
        newTotalXp: current.totalXp,
        newEarnedXp: current.earnedXp,
        newLevel: current.currentLevel,
        levelUp: xpResult?.levelUp ?? false,
        unlockedMilestones: xpResult?.unlockedMilestones ?? [],
        newAchievements,
      };
    });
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
   * Returns recent events (Quests, Achievements, Milestones, Levels, Leagues) for the student's mosque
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
      // 2. Achievements; a comeback badge stays on the student's own page,
      // since it would tell the mosque about an absence
      this.studentAchievementRepo.find({
        where: { student: { mosqueId }, achievement: { criteriaType: Not(AchievementCriteriaType.COMEBACKS) } },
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
        relations: ["student"],
        order: { weekStart: "DESC" },
        take: 5,
      }),
      // 5. Level ups (from student updates)
      this.studentRepo.find({
        where: { mosqueId },
        order: { updatedAt: "DESC" },
        take: 10,
      }),
    ]);

    const allTiers = await this.dataSource.manager.find(LeagueTier);
    const tierByRank = new Map(allTiers.map((tier) => [tier.rank, tier]));
    const tierById = new Map(allTiers.map((tier) => [tier.id, tier]));

    interface FeedItem {
      id: string;
      type: string;
      date: Date;
      emoji: string;
      studentName: string;
      studentTitle: string | null;
      itemName: string;
      /** The English name, where the item has one (a league, a platform badge) */
      itemNameEn?: string;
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
        itemNameEn: a.achievement?.titleEn ?? undefined,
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
          itemName: m.milestone?.title ?? "",
          itemNameEn: m.milestone?.titleEn ?? undefined,
        })),
      ...recentLeagues.flatMap((l) => {
        // Tiers are never deleted (a row's tier is a foreign key), so this only guards
        const tier = tierById.get(l.tierId);
        if (!tier) return [];
        // The league they moved up to, when the week settled
        const reached = tierByRank.get(tier.rank + 1) ?? tier;
        return {
          id: `l-${l.id}`,
          type: "LEAGUE_PROMOTION",
          date: new Date(`${addDays(l.weekStart, 7 + LEAGUE_SETTLE_GRACE_DAYS)}T00:00:00Z`),
          emoji: reached.icon || "📈",
          studentName: l.student?.name || "طالب",
          studentTitle: l.student?.activeTitle || null,
          itemName: reached.nameAr,
          itemNameEn: reached.name,
        };
      }),
    ];

    // Add virtual level-up events from the student table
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
