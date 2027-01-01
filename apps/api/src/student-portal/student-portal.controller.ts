/**
 * Student Portal Controller
 *
 * Secured REST API endpoints for student-facing portal features.
 * All endpoints require JWT authentication and STUDENT role.
 *
 * Base route: /student-portal
 */

import { UserRole } from "@halaqat/types";
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
  ClassSerializerInterceptor,
  Patch,
  Put,
  Query,
  Delete,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from "@nestjs/swagger";

import { StudentPortalService } from "./student-portal.service";
import { StudentQuestsService } from "./student-quests.service";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { CircleChallengeService } from "../circle-challenge/circle-challenge.service";
import { CommitmentService } from "../commitment/commitment.service";
import { RecordHomeReviewDto } from "../commitment/dto/record-home-review.dto";
import { HomeReviewService } from "../commitment/home-review.service";
import { StoreService } from "../gamification/store.service";
import { MemoryService } from "../memory/memory.service";
import { NotificationService } from "../notifications/notification.service";
import { PlansService } from "../plans/plans.service";
import { PushEndpointDto, PushSubscriptionDto, SetReminderDto } from "../reminders/dto/reminder.dto";
import { RemindersService } from "../reminders/reminders.service";
import { SeasonsService } from "../seasons/seasons.service";

@ApiTags("Student Portal")
@ApiBearerAuth("JWT-auth")
@Controller("student-portal")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
@UseInterceptors(ClassSerializerInterceptor)
export class StudentPortalController {
  constructor(
    private readonly studentPortalService: StudentPortalService,
    private readonly studentQuestsService: StudentQuestsService,
    private readonly storeService: StoreService,
    private readonly notificationService: NotificationService,
    private readonly plansService: PlansService,
    private readonly memoryService: MemoryService,
    private readonly commitmentService: CommitmentService,
    private readonly homeReviewService: HomeReviewService,
    private readonly circleChallengeService: CircleChallengeService,
    private readonly seasonsService: SeasonsService,
    private readonly remindersService: RemindersService,
  ) {}

  /**
   * GET /student-portal/quests
   *
   * Fetch all active quests grouped by category, with completion status
   * for the current student and time window (today for DAILY, this week for WEEKLY, ever for ONETIME).
   */
  @Get("quests")
  @ApiOperation({
    summary: "Get quests grouped by category",
    description:
      "Returns all active quests with completion status for the current student.",
  })
  @ApiResponse({ status: 200, description: "Grouped quests returned" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden - STUDENT role required" })
  async getQuests(@CurrentUser() user: { id: string; studentId: string }) {
    return this.studentQuestsService.getQuests(user.studentId);
  }

  /**
   * POST /student-portal/quests/:questId/complete
   *
   * Mark a quest as completed. Awards XP and updates level atomically.
   */
  @Post("quests/:questId/complete")
  @ApiOperation({
    summary: "Complete a quest",
    description:
      "Mark a quest as completed. Awards XP and updates level. Throws Conflict if already completed for the current period.",
  })
  @ApiResponse({ status: 201, description: "Quest completed successfully" })
  @ApiResponse({ status: 404, description: "Quest not found" })
  @ApiResponse({ status: 409, description: "Already completed for this period" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden - STUDENT role required" })
  async completeQuest(
    @CurrentUser() user: { id: string; studentId: string },
    @Param("questId") questId: string,
  ) {
    return this.studentQuestsService.completeQuest(user.studentId, questId);
  }

  /**
   * POST /student-portal/quests/:questId/log-progress
   *
   * Increment progress for a multi-step quest.
   */
  @Post("quests/:questId/log-progress")
  @ApiOperation({
    summary: "Log quest progress",
    description: "Increment progress for a multi-step quest. Awards XP only when target is reached.",
  })
  @ApiResponse({ status: 201, description: "Progress logged successfully" })
  @ApiResponse({ status: 404, description: "Quest not found" })
  @ApiResponse({ status: 409, description: "Already completed for this period" })
  @ApiResponse({ status: 400, description: "Invalid request (e.g. single-step quest)" })
  async logQuestProgress(
    @CurrentUser() user: { id: string; studentId: string },
    @Param("questId") questId: string,
    @Body() body: { amount?: number },
  ) {
    return this.studentQuestsService.logQuestProgress(user.studentId, questId, body.amount);
  }

  /**
   * GET /student-portal/milestones
   *
   * Fetch all milestones for the current student
   */
  @Get("milestones")
  @ApiOperation({
    summary: "Get student milestones",
    description: "Returns all unlocked and claimed milestones for the student.",
  })
  @ApiResponse({ status: 200, description: "Milestones returned" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden" })
  async getMilestones(@CurrentUser() user: { id: string; studentId: string }) {
    return this.studentPortalService.getStudentMilestones(user.studentId);
  }

  /**
   * GET /student-portal/achievements
   *
   * Fetch all achievements for the current student
   */
  @Get("achievements")
  @ApiOperation({
    summary: "Get student achievements",
    description: "Returns all achievements, with unlock status and dates for the student.",
  })
  @ApiResponse({ status: 200, description: "Achievements returned" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden" })
  async getAchievements(@CurrentUser() user: { id: string; studentId: string }) {
    return this.studentPortalService.getAchievements(user.studentId);
  }

  /**
   * POST /student-portal/milestones/:id/claim
   *
   * Claim an unlocked milestone reward
   *
   * Response: {
   *   success: true,
   *   rewardDetails: { type, value, applied },
   *   newTotalXp?: number
   * }
   */
  @Post("milestones/:id/claim")
  @ApiOperation({
    summary: "Claim a milestone reward",
    description: "Marks a StudentMilestone as claimed and applies the reward (e.g. bonus XP).",
  })
  @ApiResponse({
    status: 201,
    description: "Milestone claimed successfully",
  })
  @ApiResponse({ status: 400, description: "Already claimed" })
  @ApiResponse({ status: 404, description: "Milestone not found or unlocked" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden" })
  async claimMilestone(
    @CurrentUser() user: { id: string; studentId: string },
    @Param("id") milestoneId: string,
  ) {
    return this.studentPortalService.claimMilestone(user.studentId, milestoneId);
  }

  @Get("league/last-week-result")
  @ApiOperation({
    summary: "Get last week league result",
    description: "Returns the unseen result of the previous week: moved up a league, or kept it.",
  })
  async getLastWeekLeagueResult(
    @CurrentUser() user: { id: string; studentId: string; mosqueId: string },
  ) {
    return this.studentPortalService.getLastWeekLeagueResult(user.studentId, user.mosqueId);
  }

  @Post("league/last-week-result/seen")
  @ApiOperation({
    summary: "Mark last week league result as seen",
    description: "Marks the previous week result modal as acknowledged for this student.",
  })
  async markLastWeekLeagueResultSeen(
    @CurrentUser() user: { id: string; studentId: string; mosqueId: string },
  ) {
    return this.studentPortalService.markLastWeekLeagueResultSeen(user.studentId, user.mosqueId);
  }

  /**
   * GET /student-portal/dashboard
   *
   * Fetch aggregated data for the student dashboard.
   */
  @Get("dashboard")
  @ApiOperation({
    summary: "Get student dashboard data",
    description: "Returns XP, level, store balance and recent recitations for the dashboard",
  })
  async getDashboard(
    @CurrentUser() user: { id: string; studentId: string },
  ) {
    return this.studentPortalService.getDashboardData(user.studentId);
  }

  /**
   * GET /student-portal/plan
   *
   * The student's memorization plan: the next lesson and today's review.
   */
  @Get("plan")
  @ApiOperation({ summary: "The student's plan, next lesson and due review" })
  getPlan(@CurrentUser() user: { id: string; studentId: string; mosqueId: string }) {
    return this.plansService.forOwnStudent(user.studentId, user.mosqueId);
  }

  /**
   * GET /student-portal/memory
   *
   * The student's stability map: each juz from 0 to 100 and each memorized page.
   */
  @Get("memory")
  @ApiOperation({ summary: "The student's stability map" })
  getMemory(@CurrentUser() user: { studentId: string }) {
    return this.memoryService.mapFor(user.studentId);
  }

  /**
   * GET /student-portal/week
   *
   * This week's commitment (Saturday to Friday): the goal, the days kept,
   * rest days, and how many times the student came back after an absence.
   */
  @Get("week")
  @ApiOperation({ summary: "The student's weekly commitment and comebacks" })
  getWeek(@CurrentUser() user: { studentId: string; mosqueId: string }) {
    return this.commitmentService.weekOf(user.studentId, user.mosqueId);
  }

  /**
   * GET /student-portal/home-review
   *
   * Today's review at home, if the student marked it.
   */
  @Get("home-review")
  @ApiOperation({ summary: "The student's review at home today" })
  getHomeReview(@CurrentUser() user: { studentId: string; mosqueId: string }) {
    return this.homeReviewService.today(user.studentId, user.mosqueId);
  }

  /**
   * POST /student-portal/home-review
   *
   * "I reviewed today": pages the student memorized, once a day, for small
   * activity points. How well each page is held doesn't change (only the
   * teacher decides that).
   */
  @Post("home-review")
  @ApiOperation({ summary: "Mark today's review at home" })
  recordHomeReview(@CurrentUser() user: { studentId: string; mosqueId: string }, @Body() dto: RecordHomeReviewDto) {
    return this.studentPortalService.recordHomeReview(user.studentId, user.mosqueId, dto.pages);
  }

  /**
   * GET /student-portal/circle-goal
   *
   * The circle's goal running now with its progress and the student's part
   * this week, and the goals their circle reached with them (their badges).
   */
  @Get("circle-goal")
  @ApiOperation({ summary: "The circle's goal and the student's circle badges" })
  getCircleGoal(@CurrentUser() user: { studentId: string; mosqueId: string }) {
    return this.circleChallengeService.forStudent(user.studentId, user.mosqueId);
  }

  /**
   * GET /student-portal/season
   *
   * The season running now, the ending of the last one, the next one and the
   * student's archive of seasons (ADR 0003)
   */
  @Get("season")
  @ApiOperation({ summary: "The student's seasons: now, the ending, the next and the archive" })
  getSeasons(@CurrentUser() user: { studentId: string; mosqueId: string }) {
    return this.seasonsService.forStudent(user.studentId, user.mosqueId);
  }

  /**
   * GET /student-portal/live-feed
   *
   * Fetch real social feed data
   */
  @Get("live-feed")
  @ApiOperation({
    summary: "Get live social feed",
    description: "Returns the 10 most recent gamification events.",
  })
  @ApiResponse({ status: 200, description: "Feed returned" })
  async getLiveFeed(
    @CurrentUser() user: { id: string; studentId: string },
  ) {
    return this.studentPortalService.getLiveFeed(user.studentId);
  }

  @Post("live-feed/:feedItemKey/react")
  async toggleFeedReaction(
    @CurrentUser() user: { id: string; studentId: string },
    @Param("feedItemKey") feedItemKey: string,
  ) {
    return this.studentPortalService.toggleFeedReaction(user.studentId, feedItemKey);
  }

  @Patch("recitation-reward/:id/seen")
  @ApiOperation({
    summary: "Mark recitation reward as seen",
    description: "Marks the reward shown for a recitation (its XP, said openly) as seen",
  })
  async markRecitationRewardSeen(
    @CurrentUser() user: { id: string; studentId: string },
    @Param("id") recitationId: string,
  ) {
    return this.studentPortalService.markRecitationRewardSeen(
      user.studentId,
      recitationId,
    );
  }

  @Get("store")
  @ApiOperation({ summary: "Get available store items" })
  @ApiResponse({ status: 200, description: "Store items returned" })
  async getStoreItems(@CurrentUser() user: { id: string; studentId: string }) {
    const student = await this.studentPortalService.getStudent(user.studentId);
    return this.storeService.getStoreItems(user.studentId, student.mosqueId);
  }

  @Post("store/:itemId/purchase")
  @ApiOperation({ summary: "Purchase a store item" })
  @ApiResponse({ status: 201, description: "Item purchased successfully" })
  @ApiResponse({ status: 400, description: "Not enough XP or item out of stock" })
  async purchaseItem(
    @CurrentUser() user: { id: string; studentId: string },
    @Param("itemId") itemId: string,
  ) {
    return this.storeService.purchaseItem(user.studentId, itemId);
  }

  @Get("store/purchases")
  @ApiOperation({ summary: "Get personal purchase history" })
  @ApiResponse({ status: 200, description: "Purchase history returned" })
  async getMyPurchases(@CurrentUser() user: { id: string; studentId: string }) {
    return this.storeService.getStudentPurchases(user.studentId);
  }

  @Post("push/subscribe")
  @ApiOperation({ summary: "Subscribe to push notifications" })
  async subscribePush(
    @CurrentUser() user: { id: string; studentId: string; mosqueId: string },
    @Body() subscriptionData: PushSubscriptionDto,
  ) {
    return this.remindersService.turnOnPhone(user.studentId, user.mosqueId, subscriptionData);
  }

  @Delete("push/unsubscribe")
  @ApiOperation({ summary: "Unsubscribe from push notifications" })
  async unsubscribePush(
    @CurrentUser() user: { id: string; studentId: string },
    @Body() body: PushEndpointDto,
  ) {
    return this.notificationService.unsubscribe(user.studentId, body.endpoint);
  }

  /** GET /student-portal/reminder: the daily reminder's time and the server's push key (ADR 0004) */
  @Get("reminder")
  @ApiOperation({ summary: "The student's daily reminder" })
  getReminder(@CurrentUser() user: { studentId: string; mosqueId: string }, @Query("endpoint") endpoint?: string) {
    return this.remindersService.settings(user.studentId, user.mosqueId, endpointParam(endpoint));
  }

  /** PUT /student-portal/reminder: a quarter hour from 07:00 to 20:45, or null to turn it off */
  @Put("reminder")
  @ApiOperation({ summary: "Set or turn off the student's daily reminder" })
  setReminder(
    @CurrentUser() user: { studentId: string; mosqueId: string },
    @Body() dto: SetReminderDto,
    @Query("endpoint") endpoint?: string,
  ) {
    return this.remindersService.setTime(user.studentId, user.mosqueId, dto.time, endpointParam(endpoint));
  }
}

/** `?endpoint=`: the asking device's push endpoint, so the reminder's answer says whether it gets it */
function endpointParam(endpoint: unknown): string | undefined {
  return typeof endpoint === "string" ? endpoint.slice(0, 1000) : undefined;
}
