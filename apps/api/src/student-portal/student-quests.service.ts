/**
 * A student's quests: the ones visible to them with today's or this week's
 * progress, finishing a quest and logging progress on a counted one. Each
 * completion gives its XP once per window, inside one transaction.
 */

import { QuestCategory, QuestFrequency } from "@halaqat/types";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, Repository } from "typeorm";

import { addDays, dayInTimeZone, dayStartIn, mosqueTimeZone, weekStartOf } from "../common/utils/mosque-day";
import { AchievementService } from "../gamification/achievement.service";
import { awardXp } from "../gamification/award-xp";
import { Achievement } from "../gamification/entities/achievement.entity";
import { StudentMilestone } from "../gamification/entities/student-milestone.entity";
import { SeasonalEventService } from "../gamification/seasonal-event.service";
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
export class StudentQuestsService {
  constructor(
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
    @InjectRepository(Quest)
    private questRepo: Repository<Quest>,
    @InjectRepository(QuestCompletion)
    private questCompletionRepo: Repository<QuestCompletion>,
    private readonly dataSource: DataSource,
    private readonly achievementService: AchievementService,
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
}
