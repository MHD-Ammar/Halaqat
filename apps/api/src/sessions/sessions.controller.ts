/**
 * Sessions Controller
 *
 * REST API endpoints for managing daily sessions and attendance.
 */

import { UserRole } from "@halaqat/types";
import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
  UseGuards,
  ParseUUIDPipe,
  UseInterceptors,
  ClassSerializerInterceptor,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from "@nestjs/swagger";
import { isUUID } from "class-validator";

import { BulkAttendanceDto } from "./dto/bulk-attendance.dto";
import { CloseSessionDto } from "./dto/close-session.dto";
import { teacherScope } from "./session-access";
import { SessionsService } from "./sessions.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { MAX_QUERY_LIMIT, MAX_QUERY_PAGE, queryInt } from "../common/utils/query-int";

@ApiTags("Sessions")
@ApiBearerAuth("JWT-auth")
@Controller("sessions")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) {}

  /**
   * Get or create today's session for a circle
   * GET /api/sessions/today?circleId=...
   *
   * This is the main endpoint for the Mobile "Attendance" screen.
   * Smart initialization: creates session + attendance records if needed.
   */
  @Get("today")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Get today's session",
    description:
      "Get today's session for a circle. Returns null if not started.",
  })
  @ApiQuery({ name: "circleId", description: "Circle UUID", required: true })
  @ApiResponse({ status: 200, description: "Session details or empty" })
  findToday(
    @Query("circleId", ParseUUIDPipe) circleId: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @CurrentMosqueId() mosqueId: string,
  ) {
    const teacherId = teacherScope(user);
    return this.sessionsService.findTodaySession(circleId, mosqueId, teacherId);
  }

  /**
   * The circle's last register before today that the teacher didn't confirm
   * GET /api/sessions/previous-unsaved?circleId=...
   */
  @Get("previous-unsaved")
  @Roles(UserRole.TEACHER)
  @ApiOperation({
    summary: "The last register left unsaved",
    description:
      "The circle's last register before today, at most a week old, with the students whose rows nobody saved; null when there is none.",
  })
  @ApiQuery({ name: "circleId", description: "Circle UUID", required: true })
  @ApiQuery({ name: "skip", description: "Session UUIDs to leave out, comma-separated (20 at most)", required: false })
  @ApiResponse({ status: 200, description: "{ id, date, students: [{ id, name, recited }] } or null" })
  findPreviousUnsaved(
    @Query("circleId", ParseUUIDPipe) circleId: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @CurrentMosqueId() mosqueId: string,
    @Query("skip") skip?: unknown,
  ) {
    // Anything that isn't an id is ignored (a repeated or nested parameter
    // too): the list only narrows the answer
    const skipped = [skip ?? []]
      .flat()
      .filter((v): v is string => typeof v === "string")
      .flatMap((v) => v.split(","))
      .filter((id) => isUUID(id))
      .slice(-20); // the newest, as the card lists them last
    return this.sessionsService.findPreviousUnsaved(circleId, mosqueId, skipped, teacherScope(user));
  }

  /**
   * Start today's session
   * POST /api/sessions/today
   */
  @Post("today")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Start today's session",
    description:
      "Explicitly start a session for today. Creates attendance records.",
  })
  @ApiQuery({ name: "circleId", description: "Circle UUID", required: true })
  @ApiResponse({ status: 201, description: "Session created" })
  createToday(
    @Query("circleId", ParseUUIDPipe) circleId: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @CurrentMosqueId() mosqueId: string,
  ) {
    const teacherId = teacherScope(user);
    return this.sessionsService.createTodaySession(circleId, mosqueId, teacherId);
  }

  /**
   * Get session history for a circle
   * GET /api/sessions/history?circleId=...
   */
  @Get("history")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Get session history",
    description: "Get past sessions for a circle",
  })
  @ApiQuery({ name: "circleId", description: "Circle UUID", required: true })
  @ApiQuery({
    name: "page",
    description: "Page number",
    required: false,
  })
  @ApiQuery({
    name: "limit",
    description: "Number of sessions to return",
    required: false,
  })
  @ApiResponse({ status: 200, description: "List of past sessions" })
  getHistory(
    @Query("circleId", ParseUUIDPipe) circleId: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @CurrentMosqueId() mosqueId: string,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    const teacherId = teacherScope(user);
    return this.sessionsService.getSessionHistory(
      circleId,
      mosqueId,
      queryInt(page, 1, MAX_QUERY_PAGE),
      queryInt(limit, 30, MAX_QUERY_LIMIT),
      teacherId,
    );
  }

  /**
   * Get a single session by ID
   * GET /api/sessions/:id
   */
  @Get(":id")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Get session by ID",
    description: "Get a single session with attendance",
  })
  @ApiParam({ name: "id", description: "Session UUID" })
  @ApiResponse({ status: 200, description: "Session details" })
  @ApiResponse({ status: 404, description: "Session not found" })
  findOne(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @CurrentMosqueId() mosqueId: string,
  ) {
    const teacherId = teacherScope(user);
    return this.sessionsService.findOne(id, mosqueId, teacherId);
  }

  /**
   * Bulk update attendance for a session
   * PATCH /api/sessions/:id/attendance
   */
  @Patch(":id/attendance")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Update attendance",
    description: "Bulk update attendance status for students in a session",
  })
  @ApiParam({ name: "id", description: "Session UUID" })
  @ApiResponse({ status: 200, description: "Attendance updated successfully" })
  @ApiResponse({ status: 404, description: "Session not found" })
  updateAttendance(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() bulkDto: BulkAttendanceDto,
    @CurrentUser() user: { id: string; role: UserRole },
    @CurrentMosqueId() mosqueId: string,
  ) {
    const teacherId = teacherScope(user);
    return this.sessionsService.updateBulkAttendance(id, mosqueId, bulkDto, teacherId);
  }

  /**
   * Close a session
   * PATCH /api/sessions/:id/close
   */
  @Patch(":id/close")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "Close session",
    description: "Mark a session as closed; the rows listed in confirmed are saved as they stand",
  })
  @ApiParam({ name: "id", description: "Session UUID" })
  @ApiResponse({ status: 200, description: "Session closed successfully" })
  @ApiResponse({ status: 404, description: "Session not found" })
  closeSession(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: CloseSessionDto,
  ) {
    const teacherId = teacherScope(user);
    return this.sessionsService.closeSession(id, mosqueId, dto.confirmed, teacherId);
  }
}
