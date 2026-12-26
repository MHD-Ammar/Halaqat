/**
 * Plans Controller
 *
 * Staff read and set a student's memorization plan, and the session screen
 * reads today's lesson and review for a whole circle.
 */

import { UserRole } from "@halaqat/types";
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Put, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";

import { SavePlanDto } from "./dto/save-plan.dto";
import { PlansService } from "./plans.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";

@ApiTags("Memorization plans")
@ApiBearerAuth("JWT-auth")
@Controller("plans")
@UseGuards(JwtAuthGuard, RolesGuard)
export class PlansController {
  constructor(private readonly plans: PlansService) {}

  @Get("student/:studentId")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({ summary: "A student's plan, next lesson and due review" })
  forStudent(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.plans.forStudent(studentId, mosqueId, user);
  }

  @Put("student/:studentId")
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @ApiOperation({ summary: "Set or change a student's plan" })
  save(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @Body() dto: SavePlanDto,
  ) {
    return this.plans.save(studentId, mosqueId, user, dto);
  }

  @Delete("student/:studentId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @ApiOperation({ summary: "Remove a student's plan" })
  remove(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.plans.remove(studentId, mosqueId, user);
  }

  @Get("circle/:circleId")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({ summary: "Today's lesson and review for each student of a circle" })
  forCircle(
    @Param("circleId", ParseUUIDPipe) circleId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.plans.forCircle(circleId, mosqueId, user);
  }
}
