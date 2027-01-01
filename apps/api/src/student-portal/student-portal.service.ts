/**
 * Student Portal Service: the student's home (dashboard), gifts and
 * milestones, badges, home review, last week's league and the live feed.
 * Quests are in StudentQuestsService.
 */

import { LEVEL_GIFT_MESSAGES, levelGiftProblem, levelGiftXp } from "@halaqat/types";
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, Repository, MoreThan, Not } from "typeorm";

import { HomeReviewService } from "../commitment/home-review.service";
import { XP_LEVEL_CURVE } from "../common/constants/leveling-curve";
import { addDays } from "../common/utils/mosque-day";
import { AchievementService } from "../gamification/achievement.service";
import { awardXp, AwardXpResult } from "../gamification/award-xp";
import { AchievementCriteriaType } from "../gamification/entities/achievement.entity";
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
import { Student } from "../students/entities/student.entity";

@Injectable()
export class StudentPortalService {
  constructor(
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
    @InjectRepository(Recitation)
    private recitationRepo: Repository<Recitation>,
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
   * Get student details
   */
  async getStudent(studentId: string): Promise<Student> {
    const student = await this.studentRepo.findOne({ where: { id: studentId } });
    if (!student) throw new NotFoundException("Student not found");
    return student;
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
