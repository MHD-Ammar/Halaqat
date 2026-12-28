/**
 * Circle Challenge Controller
 *
 * Staff set a goal for the whole circle (the circle's teacher, or an admin
 * or supervisor of the mosque). Students read theirs in the student portal.
 */

import { UserRole } from "@halaqat/types";
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";

import { CircleChallengeService } from "./circle-challenge.service";
import { CreateCircleChallengeDto } from "./dto/create-circle-challenge.dto";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { SessionCaller } from "../sessions/session-access";

@ApiTags("Circle challenges")
@ApiBearerAuth("JWT-auth")
@Controller("circles/:circleId/challenges")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
export class CircleChallengeController {
  constructor(private readonly challenges: CircleChallengeService) {}

  @Get()
  @ApiOperation({ summary: "The circle's challenges with their progress, the newest first" })
  list(
    @Param("circleId", ParseUUIDPipe) circleId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: SessionCaller,
  ) {
    return this.challenges.list(circleId, mosqueId, user);
  }

  @Post()
  @ApiOperation({ summary: "Set a goal for the whole circle" })
  create(
    @Param("circleId", ParseUUIDPipe) circleId: string,
    @Body() dto: CreateCircleChallengeDto,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: SessionCaller,
  ) {
    return this.challenges.create(circleId, mosqueId, user, dto);
  }

  @Delete(":challengeId")
  @HttpCode(204)
  @ApiOperation({ summary: "Remove a challenge that hasn't ended" })
  async remove(
    @Param("circleId", ParseUUIDPipe) circleId: string,
    @Param("challengeId", ParseUUIDPipe) challengeId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: SessionCaller,
  ) {
    await this.challenges.remove(circleId, challengeId, mosqueId, user);
  }
}
