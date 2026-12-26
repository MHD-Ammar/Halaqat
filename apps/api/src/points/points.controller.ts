/**
 * Points Controller
 *
 * REST API endpoints for managing points and point rules.
 */

import { UserRole } from "@halaqat/types";
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
  UseInterceptors,
  ClassSerializerInterceptor,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";

import { AddManualPointsDto } from "./dto/add-manual-points.dto";
import { AwardByRuleDto } from "./dto/award-by-rule.dto";
import { BulkUpdatePointRulesDto } from "./dto/bulk-update-point-rules.dto";
import { CreatePointRuleDto } from "./dto/create-point-rule.dto";
import { UpdatePointRuleDto } from "./dto/update-point-rule.dto";
import { PointsService } from "./points.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { MAX_QUERY_LIMIT, queryInt } from "../common/utils/query-int";
import { SessionCaller } from "../sessions/session-access";
import { UsersService } from "../users/users.service";

@ApiTags("Points")
@ApiBearerAuth("JWT-auth")
@Controller("points")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class PointsController {
  constructor(
    private readonly pointsService: PointsService,
    private readonly usersService: UsersService,
  ) {}

  // ==================== POINT RULES (Admin) ====================

  /**
   * Get all point rules for the current user's mosque
   * GET /api/points/rules
   */
  @Get("rules")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Get all point rules",
    description: "Get all point rules for the current user's mosque (Admin only)",
  })
  @ApiResponse({ status: 200, description: "List of point rules" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  findAllRules(@CurrentMosqueId() mosqueId: string) {
    return this.pointsService.findAllRules(mosqueId);
  }

  /**
   * Get teacher-visible rules for Quick Reward menu
   * GET /api/points/rules/teacher
   */
  @Get("rules/teacher")
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @ApiOperation({
    summary: "Get teacher-visible rules",
    description: "Get reward rules visible to teachers for Quick Reward menu",
  })
  @ApiResponse({ status: 200, description: "List of teacher-visible rules" })
  findTeacherRules(@CurrentMosqueId() mosqueId: string) {
    return this.pointsService.findTeacherVisibleRules(mosqueId);
  }

  /**
   * Create a custom reward rule
   * POST /api/points/rules
   */
  @Post("rules")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Create custom rule",
    description: "Create a new custom reward rule (Admin only)",
  })
  @ApiResponse({ status: 201, description: "Rule created successfully" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  createRule(
    @Body() dto: CreatePointRuleDto,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.pointsService.createCustomRule(mosqueId, dto);
  }

  /**
   * Delete a custom rule (non-system rules only)
   * DELETE /api/points/rules/:id
   */
  @Delete("rules/:id")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Delete custom rule",
    description: "Delete a custom reward rule (Admin only, system rules cannot be deleted)",
  })
  @ApiParam({ name: "id", description: "Rule ID" })
  @ApiResponse({ status: 200, description: "Rule deleted successfully" })
  @ApiResponse({ status: 403, description: "Cannot delete system rules" })
  @ApiResponse({ status: 404, description: "Rule not found" })
  async deleteRule(
    @Param("id", ParseIntPipe) id: number,
    @CurrentMosqueId() mosqueId: string,
  ) {
    await this.pointsService.deleteCustomRule(id, mosqueId);
    return { message: "Rule deleted successfully" };
  }

  /**
   * Update a point rule
   * PATCH /api/points/rules/:key
   */
  @Patch("rules/:key")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Update point rule",
    description: "Update a point rule by key (Admin only)",
  })
  @ApiParam({ name: "key", description: "Point rule key" })
  @ApiResponse({ status: 200, description: "Point rule updated" })
  @ApiResponse({ status: 404, description: "Rule not found" })
  updateRule(
    @Param("key") key: string,
    @Body() dto: UpdatePointRuleDto,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.pointsService.updateRule(key, mosqueId, dto);
  }

  /**
   * Bulk update point rules
   * PUT /api/points/rules
   */
  @Put("rules")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Bulk update point rules",
    description: "Update multiple point rules at once (Admin only)",
  })
  @ApiResponse({ status: 200, description: "Point rules updated" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  async bulkUpdateRules(
    @Body() dto: BulkUpdatePointRulesDto,
    @CurrentMosqueId() mosqueId: string,
  ) {
    const updatedRules = await this.pointsService.bulkUpdateRules(mosqueId, dto);
    return {
      message: "Point rules updated successfully",
      data: updatedRules,
    };
  }

  // ==================== QUICK REWARD (Teacher) ====================

  /**
   * Award points by rule (for Quick Reward)
   * POST /api/points/award-by-rule
   */
  @Post("award-by-rule")
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @ApiOperation({
    summary: "Award points by rule",
    description: "Award points to a student using a specific reward rule",
  })
  @ApiResponse({ status: 201, description: "Points awarded successfully" })
  @ApiResponse({ status: 400, description: "Validation error or budget exceeded" })
  @ApiResponse({ status: 404, description: "Rule not found" })
  awardByRule(
    @Body() dto: AwardByRuleDto,
    @CurrentUser() user: SessionCaller,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.pointsService.awardPointsByRule(dto, user, mosqueId);
  }

  // ==================== MANUAL POINTS ====================

  /**
   * Add manual points (with budget enforcement)
   * POST /api/points/manual
   */
  @Post("manual")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Add manual points",
    description: "Add bonus/penalty points to a student (with budget limits)",
  })
  @ApiResponse({ status: 201, description: "Points added successfully" })
  @ApiResponse({
    status: 400,
    description: "Budget exceeded or validation error",
  })
  addManualPoints(
    @Body() dto: AddManualPointsDto,
    @CurrentUser() user: SessionCaller,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.pointsService.addManualPoints(dto, user, mosqueId);
  }

  /**
   * Get teacher's budget usage for a session
   * GET /api/points/budget?sessionId=...
   */
  @Get("budget")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Get budget usage",
    description: "Get teacher's manual points budget usage for the current week",
  })
  @ApiResponse({ status: 200, description: "Budget usage details" })
  async getBudgetUsage(@CurrentUser() user: { id: string }) {
    // We need the user's mosqueId to get the limit
    const userProfile = await this.usersService.findProfile(user.id);
    const mosqueId = userProfile?.mosqueId;
    const limit = userProfile?.mosque?.manualPointLimit ?? 20;

    // Use dummy mosqueId if not found (shouldn't happen for active users)
    const effectiveMosqueId = mosqueId || "unknown";

    const used = await this.pointsService.getTeacherWeeklyBudgetUsage(
      user.id,
      effectiveMosqueId,
    );

    return {
      used,
      limit,
      remaining: Math.max(0, limit - used),
    };
  }

  // ==================== POINT HISTORY ====================

  /**
   * Get point history for a student
   * GET /api/points/history/:studentId
   */
  @Get("history/:studentId")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Get point history",
    description: "Get point history for a student",
  })
  @ApiParam({ name: "studentId", description: "Student UUID" })
  @ApiQuery({
    name: "limit",
    required: false,
    description: "Max records to return",
  })
  @ApiResponse({ status: 200, description: "List of point transactions" })
  getStudentHistory(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: SessionCaller,
    @Query("limit") limit?: string,
  ) {
    return this.pointsService.getStudentHistory(
      studentId,
      mosqueId,
      user,
      queryInt(limit, 50, MAX_QUERY_LIMIT),
    );
  }

  /**
   * Get student's total points
   * GET /api/points/total/:studentId
   */
  @Get("total/:studentId")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Get total points",
    description: "Get student's total point balance",
  })
  @ApiParam({ name: "studentId", description: "Student UUID" })
  @ApiResponse({ status: 200, description: "Total points" })
  getStudentTotalPoints(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: SessionCaller,
  ) {
    return this.pointsService.getStudentTotalPoints(studentId, mosqueId, user);
  }
}
