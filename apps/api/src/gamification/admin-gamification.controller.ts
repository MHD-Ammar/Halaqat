import { UserRole } from "@halaqat/types";
import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Patch,
  Body,
  Param,
  UseGuards,
} from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";

import { AdminGamificationService } from "./admin-gamification.service";
import { CreateMilestoneDto, UpdateMilestoneDto } from "./dto/milestone.dto";
import { CreateStoreItemDto, UpdateStoreItemDto, StoreItemActiveDto } from "./dto/store-item.dto";
import { Achievement } from "./entities/achievement.entity";
import { SeasonalEvent } from "./entities/seasonal-event.entity";
import { LeagueService } from "./league.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { SaveOnce } from "../common/save-once/save-once.decorator";
import { Quest } from "../quests/entities/quest.entity";

@ApiTags("Admin Gamification")
@Controller("gamification/admin")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class AdminGamificationController {
  constructor(
    private readonly gamificationService: AdminGamificationService,
    private readonly leagueService: LeagueService,
  ) {}

  // --- Quests ---
  @Get("quests")
  @ApiOperation({ summary: "List all quests (Admin)" })
  async getQuests(@CurrentMosqueId() mosqueId: string) {
    return this.gamificationService.getQuests(mosqueId);
  }

  @Post("quests")
  @ApiOperation({ summary: "Create a new quest (Admin)" })
  async createQuest(
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: Partial<Quest>,
  ) {
    return this.gamificationService.createQuest(mosqueId, dto);
  }

  @Put("quests/:id")
  @ApiOperation({ summary: "Update a quest (Admin)" })
  async updateQuest(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: Partial<Quest>,
  ) {
    return this.gamificationService.updateQuest(id, mosqueId, dto);
  }

  @Delete("quests/:id")
  @ApiOperation({ summary: "Delete a quest (Admin)" })
  async deleteQuest(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.gamificationService.deleteQuest(id, mosqueId);
  }

  // --- Milestones ---
  @Get("milestones")
  @ApiOperation({ summary: "List all milestones (Admin)" })
  async getMilestones(@CurrentMosqueId() mosqueId: string) {
    return this.gamificationService.getMilestones(mosqueId);
  }

  @Post("milestones")
  @SaveOnce()
  @ApiOperation({ summary: "Create a new milestone (Admin)" })
  async createMilestone(
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: CreateMilestoneDto,
  ) {
    return this.gamificationService.createMilestone(mosqueId, dto);
  }

  @Put("milestones/:id")
  @SaveOnce()
  @ApiOperation({ summary: "Update a milestone (Admin)" })
  async updateMilestone(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: UpdateMilestoneDto,
  ) {
    return this.gamificationService.updateMilestone(id, mosqueId, dto);
  }

  @Delete("milestones/:id")
  @ApiOperation({ summary: "Delete a milestone (Admin)" })
  async deleteMilestone(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.gamificationService.deleteMilestone(id, mosqueId);
  }

  // --- Achievements ---
  @Get("achievements")
  @ApiOperation({ summary: "List all achievements (Admin)" })
  async getAchievements(@CurrentMosqueId() mosqueId: string) {
    return this.gamificationService.getAchievements(mosqueId);
  }

  @Post("achievements")
  @ApiOperation({ summary: "Create a new achievement (Admin)" })
  async createAchievement(
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: Partial<Achievement>,
  ) {
    return this.gamificationService.createAchievement(mosqueId, dto);
  }

  @Put("achievements/:id")
  @ApiOperation({ summary: "Update an achievement (Admin)" })
  async updateAchievement(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: Partial<Achievement>,
  ) {
    return this.gamificationService.updateAchievement(id, mosqueId, dto);
  }

  @Delete("achievements/:id")
  @ApiOperation({ summary: "Delete an achievement (Admin)" })
  async deleteAchievement(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.gamificationService.deleteAchievement(id, mosqueId);
  }

  @Post("leagues/process-weekly-reset")
  @ApiOperation({
    summary: "Settle the mosque's league weeks that ended a day or more ago (Admin)",
    description: "Weeks settle a day after they end, so late sessions still count. Returns how many weeks and rows settled.",
  })
  async processWeeklyLeagueReset(@CurrentMosqueId() mosqueId: string) {
    return this.leagueService.processWeeklyReset(mosqueId);
  }

  // --- Store Items ---
  @Get("store-items")
  @ApiOperation({ summary: "List all store items (Admin)" })
  async getStoreItems(@CurrentMosqueId() mosqueId: string) {
    return this.gamificationService.getStoreItems(mosqueId);
  }

  @Post("store-items")
  @SaveOnce()
  @ApiOperation({ summary: "Create a new store item (Admin)" })
  async createStoreItem(
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: CreateStoreItemDto,
  ) {
    return this.gamificationService.createStoreItem(mosqueId, dto);
  }

  @Put("store-items/:id")
  @SaveOnce()
  @ApiOperation({ summary: "Update a store item (Admin)" })
  async updateStoreItem(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: UpdateStoreItemDto,
  ) {
    return this.gamificationService.updateStoreItem(id, mosqueId, dto);
  }

  @Delete("store-items/:id")
  @ApiOperation({ summary: "Delete a store item (Admin)" })
  async deleteStoreItem(@Param("id") id: string, @CurrentMosqueId() mosqueId: string) {
    return this.gamificationService.deleteStoreItem(id, mosqueId);
  }

  @Put("store-items/:id/active")
  @ApiOperation({ summary: "Put a store item on sale or take it off (Admin)" })
  async setStoreItemActive(@Param("id") id: string, @CurrentMosqueId() mosqueId: string, @Body() dto: StoreItemActiveDto) {
    return this.gamificationService.setStoreItemActive(id, mosqueId, dto.isActive);
  }

  // --- Seasonal Events ---
  @Get("events")
  @ApiOperation({ summary: "List all seasonal events (Admin)" })
  async getEvents(@CurrentMosqueId() mosqueId: string) {
    return this.gamificationService.getEvents(mosqueId);
  }

  @Post("events")
  @ApiOperation({ summary: "Create a new seasonal event (Admin)" })
  async createEvent(@CurrentMosqueId() mosqueId: string, @Body() dto: Partial<SeasonalEvent>) {
    return this.gamificationService.createEvent(mosqueId, dto);
  }

  @Put("events/:id")
  @ApiOperation({ summary: "Update a seasonal event (Admin)" })
  async updateEvent(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: Partial<SeasonalEvent>,
  ) {
    return this.gamificationService.updateEvent(id, mosqueId, dto);
  }

  @Delete("events/:id")
  @ApiOperation({ summary: "Delete a seasonal event (Admin)" })
  async deleteEvent(@Param("id") id: string, @CurrentMosqueId() mosqueId: string) {
    return this.gamificationService.deleteEvent(id, mosqueId);
  }

  @Get("events/:id/quests")
  @ApiOperation({ summary: "List all quests for an event (Admin)" })
  async getEventQuests(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.gamificationService.getEventQuests(id, mosqueId);
  }

  @Post("events/:id/quests")
  @ApiOperation({ summary: "Add a quest to an event (Admin)" })
  async addQuestToEvent(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: { questId: string; bonusXp?: number },
  ) {
    return this.gamificationService.addQuestToEvent(id, mosqueId, dto.questId, dto.bonusXp);
  }

  @Delete("events/:eventId/quests/:questId")
  @ApiOperation({ summary: "Remove a quest from an event (Admin)" })
  async removeQuestFromEvent(
    @Param("eventId") eventId: string,
    @Param("questId") questId: string,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.gamificationService.removeQuestFromEvent(eventId, mosqueId, questId);
  }

  // --- Store Fulfillments ---
  @Get("pending-fulfillments")
  @ApiOperation({ summary: "List all pending store fulfillments (Admin)" })
  async getPendingFulfillments(@CurrentMosqueId() mosqueId: string) {
    return this.gamificationService.getPendingFulfillments(mosqueId);
  }

  @Patch("fulfillments/:id")
  @ApiOperation({ summary: "Update store fulfillment status (Admin)" })
  async updateFulfillmentStatus(
    @Param("id") id: string,
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: { status: "fulfilled" | "cancelled"; notes?: string },
  ) {
    return this.gamificationService.updateFulfillmentStatus(
      id,
      mosqueId,
      dto.status,
      dto.notes,
    );
  }
}
