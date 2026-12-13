import { UserRole } from "@halaqat/types";
import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  BadRequestException,
  ParseUUIDPipe,
} from "@nestjs/common";
import { ApiTags, ApiOperation } from "@nestjs/swagger";
import { Response } from "express";

import { DailyChallengeService } from "./daily-challenge.service";
import { SubmitDailyChallengeDto } from "./dto/submit-daily-challenge.dto";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { SessionCaller } from "../sessions/session-access";

@ApiTags("Daily Challenge")
@Controller("daily-challenge")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
export class DailyChallengeController {
  constructor(private readonly challengeService: DailyChallengeService) {}

  @Get("active-campaign")
  @ApiOperation({ summary: "Get the caller's mosque active campaign form (Staff)" })
  async getActiveCampaign(@CurrentMosqueId() mosqueId: string) {
    return this.challengeService.getActiveCampaign(mosqueId);
  }

  @Get("circles")
  @ApiOperation({ summary: "List the caller's mosque circles (Staff)" })
  async getCircles(@CurrentMosqueId() mosqueId: string, @CurrentUser() caller: SessionCaller) {
    return this.challengeService.getCircles(mosqueId, caller);
  }

  @Get("students/:circleId")
  @ApiOperation({ summary: "List students in one of the caller's mosque circles (Staff)" })
  async getStudents(
    @Param("circleId", ParseUUIDPipe) circleId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() caller: SessionCaller,
  ) {
    return this.challengeService.getStudents(circleId, mosqueId, caller);
  }

  @Get("student-info/:studentId")
  @ApiOperation({ summary: "Get student info & streak (Staff)" })
  async getStudentInfo(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() caller: SessionCaller,
    @Query("campaign") campaign: string = "ramadan",
  ) {
    return this.challengeService.getStudentInfo(studentId, mosqueId, caller, campaign);
  }

  @Post("submit")
  @ApiOperation({ summary: "Submit the daily challenge for a student of the caller's mosque (Staff)" })
  async submit(
    @Body() dto: SubmitDailyChallengeDto,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() caller: SessionCaller,
  ) {
    return this.challengeService.submit(dto, mosqueId, caller);
  }

  @Get("submissions/weekly")
  @ApiOperation({
    summary: "Get weekly submissions for a circle (Teacher)",
    description: "Returns all students in circle with their submissions for the specified date range",
  })
  async getWeeklySubmissions(
    @Query("circleId", ParseUUIDPipe) circleId: string,
    @Query("startDate") startDate: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() caller: SessionCaller,
    @Query("campaign") campaign: string = "ramadan",
  ) {
    if (!startDate) {
      throw new BadRequestException("startDate is required");
    }
    return this.challengeService.getWeeklySubmissions(circleId, mosqueId, caller, startDate, campaign);
  }

  @Get("submission/:id")
  @ApiOperation({ summary: "Get single submission details (Teacher)" })
  async getSubmission(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() caller: SessionCaller,
  ) {
    return this.challengeService.getSubmissionById(id, mosqueId, caller);
  }

  @Get("leaderboard")
  @ApiOperation({ summary: "Get the caller's mosque leaderboard (Staff)" })
  async getLeaderboard(
    @CurrentMosqueId() mosqueId: string,
    @Query("campaign") campaign: string = "ramadan",
  ) {
    return this.challengeService.getLeaderboard(mosqueId, campaign);
  }

  // ─── Admin Endpoints ─────────────────────────────────────────────────────

  @Get("export/excel")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Export submissions to Excel (Admin)",
    description: "Streams an .xlsx file with all submissions in the date range",
  })
  async exportToExcel(
    @CurrentMosqueId() mosqueId: string,
    @Query("startDate") startDate: string,
    @Query("endDate") endDate: string,
    @Res() res: Response,
    @Query("campaign") campaign: string = "ramadan",
  ) {
    if (!startDate || !endDate) {
      throw new BadRequestException("startDate and endDate are required");
    }

    const workbook = await this.challengeService.exportToExcel(
      mosqueId,
      campaign,
      startDate,
      endDate,
    );

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=submissions_${startDate}_${endDate}.xlsx`,
    );

    await workbook.xlsx.write(res);
    res.end();
  }

  @Get("submissions/admin-list")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Get paginated submissions for Admin Dashboard",
    description: "Paginates by students with their submissions in date range",
  })
  async getAdminSubmissionsList(
    @CurrentMosqueId() mosqueId: string,
    @Query("startDate") startDate: string,
    @Query("endDate") endDate: string,
    @Query("page") page: string = "1",
    @Query("limit") limit: string = "20",
    @Query("campaign") campaign: string = "ramadan",
  ) {
    if (!startDate || !endDate) {
      throw new BadRequestException("startDate and endDate are required");
    }

    return this.challengeService.getAdminSubmissionsList(
      mosqueId,
      Number(page) || 1,
      Number(limit) || 20,
      startDate,
      endDate,
      campaign,
    );
  }

  @Patch("submissions/:id")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Override Submission (Admin)",
    description: "Manually adjust a student's submission data or XP",
  })
  async overrideSubmission(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: { submissionData?: Record<string, any>; xpEarned?: number },
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.challengeService.overrideSubmission(id, mosqueId, dto);
  }

  @Post("campaigns/reset-streaks")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Reset Streaks (Admin)",
    description: "Reset streaks to 0 for the admin's mosque, optionally one circle. Any mosqueId in the body is ignored.",
  })
  async resetStreaks(
    @Body() dto: { mosqueId?: string; circleId?: string },
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.challengeService.resetStreaks(mosqueId, dto?.circleId);
  }
}
