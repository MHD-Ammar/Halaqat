/**
 * Analytics Controller
 *
 * Exposes analytics endpoints for Admin/Supervisor and Teacher dashboards.
 */

import { UserRole } from "@halaqat/types";
import { Controller, Get, ParseUUIDPipe, Query, UseGuards } from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from "@nestjs/swagger";

import { AlertsService } from "./alerts.service";
import { AnalyticsService } from "./analytics.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";

@ApiTags("Analytics")
@ApiBearerAuth("JWT-auth")
@Controller("analytics")
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnalyticsController {
  constructor(
    private readonly analyticsService: AnalyticsService,
    private readonly alertsService: AlertsService,
  ) {}

  /**
   * GET /analytics/alerts
   * The early warning list: students falling behind or drifting away, each
   * with what happened, for the supervisor to act on.
   */
  @Get("alerts")
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({ summary: "Students who need a look: two absences, no recitation for 10 days, falling grades" })
  alerts(@CurrentMosqueId() mosqueId: string) {
    return this.alertsService.forMosque(mosqueId);
  }

  /**
   * GET /analytics/overview
   * Returns daily statistics for the entire mosque
   */
  @Get("overview")
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Get daily overview",
    description: "Get mosque-wide daily statistics (Admin/Supervisor)",
  })
  @ApiResponse({ status: 200, description: "Daily overview statistics" })
  @ApiResponse({
    status: 403,
    description: "Forbidden - requires ADMIN or SUPERVISOR role",
  })
  async getOverview(@CurrentMosqueId() mosqueId: string) {
    const data = await this.analyticsService.getDailyOverview(mosqueId);
    return {
      message: "Daily overview retrieved successfully",
      data,
    };
  }

  /**
   * GET /analytics/my-overview
   * Returns role-based statistics for the current user
   * - Admin: Mosque-wide stats
   * - Teacher: Circle-specific stats
   * - Examiner: Exam stats
   */
  @Get("my-overview")
  @Roles(UserRole.ADMIN, UserRole.TEACHER, UserRole.EXAMINER)
  @ApiOperation({
    summary: "Get role-based overview",
    description: "Get daily stats based on user role (Admin/Teacher/Examiner)",
  })
  @ApiResponse({ status: 200, description: "Role-based statistics" })
  @ApiResponse({
    status: 403,
    description: "Forbidden - requires ADMIN, TEACHER, or EXAMINER role",
  })
  async getMyOverview(
    @CurrentUser() user: { id: string; role: string },
    @CurrentMosqueId() mosqueId: string,
  ) {
    const data = await this.analyticsService.getRoleBasedOverview(
      user.id,
      user.role,
      mosqueId,
    );
    return {
      message: "Overview retrieved successfully",
      data,
    };
  }

  /**
   * GET /analytics/teachers
   * Returns performance data for all teachers
   */
  @Get("teachers")
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Get teacher performance",
    description: "Get performance metrics for all teachers (Admin/Supervisor)",
  })
  @ApiResponse({ status: 200, description: "Teacher performance data" })
  @ApiResponse({
    status: 403,
    description: "Forbidden - requires ADMIN or SUPERVISOR role",
  })
  async getTeacherPerformance(@CurrentMosqueId() mosqueId: string) {
    const data = await this.analyticsService.getTeacherPerformance(
      mosqueId,
    );
    return {
      message: "Teacher performance retrieved successfully",
      data,
    };
  }

  /**
   * GET /analytics/teacher-dashboard
   * Returns comprehensive dashboard data for a teacher within a date range
   */
  @Get("teacher-dashboard")
  @Roles(UserRole.TEACHER)
  @ApiOperation({
    summary: "Get teacher dashboard",
    description:
      "Get comprehensive dashboard stats for a teacher with date range filtering",
  })
  @ApiQuery({
    name: "from",
    required: false,
    description: "Start date (YYYY-MM-DD), defaults to 7 days ago",
  })
  @ApiQuery({
    name: "to",
    required: false,
    description: "End date (YYYY-MM-DD), defaults to today",
  })
  @ApiQuery({
    name: "circleId",
    required: false,
    description: "Only this circle (one the teacher teaches); all their circles when left out",
  })
  @ApiResponse({ status: 200, description: "Teacher dashboard data" })
  @ApiResponse({
    status: 403,
    description: "Forbidden - requires TEACHER role",
  })
  @ApiResponse({ status: 404, description: "The circle is not one the teacher teaches" })
  async getTeacherDashboard(
    @CurrentUser() user: { id: string },
    @CurrentMosqueId() mosqueId: string,
    @Query("from") fromStr?: string,
    @Query("to") toStr?: string,
    @Query("circleId", new ParseUUIDPipe({ optional: true })) circleId?: string,
  ) {
    // Default to last 7 days if not provided
    const to = toStr ? new Date(toStr) : new Date();
    const from = fromStr
      ? new Date(fromStr)
      : new Date(to.getTime() - 7 * 24 * 60 * 60 * 1000);

    // Normalize dates to start/end of day
    from.setHours(0, 0, 0, 0);
    to.setHours(23, 59, 59, 999);

    const data = await this.analyticsService.getTeacherDashboard(
      user.id,
      mosqueId,
      from,
      to,
      circleId,
    );
    return {
      message: "Teacher dashboard retrieved successfully",
      data,
    };
  }
}

