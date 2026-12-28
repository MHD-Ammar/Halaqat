/**
 * Rest Days Controller
 *
 * The teacher declares rest days for their circle (exams, a holiday); they
 * leave the circle's weekly goal. Admins and supervisors can too.
 */

import { UserRole } from "@halaqat/types";
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";

import { CreateRestDaysDto } from "./dto/create-rest-days.dto";
import { RestDaysService } from "./rest-days.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { SessionCaller } from "../sessions/session-access";

@ApiTags("Rest days")
@ApiBearerAuth("JWT-auth")
@Controller("circles/:circleId/rest-days")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
export class RestDaysController {
  constructor(private readonly restDays: RestDaysService) {}

  @Get()
  @ApiOperation({ summary: "The circle's rest days from this week on" })
  list(
    @Param("circleId", ParseUUIDPipe) circleId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: SessionCaller,
  ) {
    return this.restDays.list(circleId, mosqueId, user);
  }

  @Post()
  @ApiOperation({ summary: "Declare rest days for the circle" })
  create(
    @Param("circleId", ParseUUIDPipe) circleId: string,
    @Body() dto: CreateRestDaysDto,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: SessionCaller,
  ) {
    return this.restDays.create(circleId, mosqueId, user, dto);
  }

  @Delete(":restDayId")
  @HttpCode(204)
  @ApiOperation({ summary: "Take back rest days that haven't ended" })
  async remove(
    @Param("circleId", ParseUUIDPipe) circleId: string,
    @Param("restDayId", ParseUUIDPipe) restDayId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: SessionCaller,
  ) {
    await this.restDays.remove(circleId, restDayId, mosqueId, user);
  }
}
