/**
 * Review at home: once a day the student names the pages they reviewed and
 * gets small activity points. Stability never changes from it.
 */

import { HOME_REVIEW } from "@halaqat/types";
import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, Repository } from "typeorm";

import { HomeReview } from "./entities/home-review.entity";
import { homeReviewPagesProblem } from "./home-review-rules";
import { mosqueToday } from "../common/utils/mosque-day";
import { isUniqueViolation } from "../common/utils/unique-violation";
import { awardXp } from "../gamification/award-xp";
import { StudentMilestone } from "../gamification/entities/student-milestone.entity";
import { PageMemory } from "../memory/entities/page-memory.entity";

export interface HomeReviewToday {
  /** The mosque's today */
  today: string;
  /** Today's review, or null when not marked yet */
  pages: number[] | null;
  /** The activity points one day's review gives */
  xp: number;
}

export interface HomeReviewRecorded extends HomeReviewToday {
  levelUp: boolean;
  /** The level and everything earned after the points, for the level-up window */
  currentLevel: number;
  earnedXp: number;
  /** The level gifts these points reached, for the window to say a gift waits */
  unlockedMilestones: StudentMilestone[];
}

@Injectable()
export class HomeReviewService {
  constructor(@InjectRepository(HomeReview) private readonly reviewRepo: Repository<HomeReview>) {}

  /** The student's review at home today, if they marked it. */
  async today(studentId: string, mosqueId: string): Promise<HomeReviewToday> {
    const today = await mosqueToday(this.reviewRepo.manager, mosqueId);
    const row = await this.reviewRepo.findOne({ where: { studentId, mosqueId, day: today }, select: ["id", "pages"] });
    return { today, pages: row?.pages ?? null, xp: HOME_REVIEW.xp };
  }

  /**
   * Marks today's review at home (pages the student has memorized) and gives
   * its activity points, once a day. They raise the level and the store
   * balance, never the weekly league: the student's own word stays out of
   * rankings (reference study, rule 1; the circle and mosque boards that
   * sort by earned XP give way to the league).
   */
  async record(studentId: string, mosqueId: string, pages: number[]): Promise<HomeReviewRecorded> {
    const sorted = [...pages].sort((a, b) => a - b);
    const problem = homeReviewPagesProblem(sorted);
    if (problem) throw new BadRequestException(problem);
    // "From their list": only pages the student has memorized
    const known = await this.reviewRepo.manager.count(PageMemory, {
      where: { studentId, mosqueId, learned: true, page: In(sorted) },
    });
    if (known !== sorted.length) throw new BadRequestException("Pick pages you have memorized");
    const today = await mosqueToday(this.reviewRepo.manager, mosqueId);
    try {
      const award = await this.reviewRepo.manager.transaction(async (manager) => {
        await manager.insert(HomeReview, { studentId, mosqueId, day: today, pages: sorted });
        return awardXp(manager, studentId, HOME_REVIEW.xp);
      });
      return {
        today,
        pages: sorted,
        xp: HOME_REVIEW.xp,
        levelUp: award.levelUp,
        currentLevel: award.currentLevel,
        earnedXp: award.earnedXp,
        unlockedMilestones: award.unlockedMilestones,
      };
    } catch (error) {
      if (isUniqueViolation(error, "home_review")) throw new ConflictException("You already marked today's review");
      throw error;
    }
  }
}
