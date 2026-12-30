/**
 * Student Portal Leaderboard Controller
 *
 * The weekly league, the only ranking a student sees: the first three and
 * their own place, never the bottom (reference study, rule 4).
 */

import { UserRole } from "@halaqat/types";
import {
  Controller,
  Get,
  UseGuards,
  UseInterceptors,
  ClassSerializerInterceptor,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from "@nestjs/swagger";

import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { LeagueService } from "../gamification/league.service";

@ApiTags("Student Portal")
@ApiBearerAuth("JWT-auth")
@Controller("student-portal/leaderboard")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.STUDENT)
@UseInterceptors(ClassSerializerInterceptor)
export class LeaderboardController {
  constructor(private readonly leagueService: LeagueService) {}

  @Get("league")
  @ApiOperation({ summary: "Get League Leaderboard" })
  @ApiResponse({ status: 200, description: "The first three of the student's weekly league and their own place." })
  async getLeagueLeaderboard(
    @CurrentUser() user: { id: string; studentId: string; mosqueId: string },
  ) {
    return this.leagueService.getLeagueLeaderboard(user.studentId, user.mosqueId);
  }
}
