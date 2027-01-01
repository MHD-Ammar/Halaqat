/**
 * Seasons Controller (ADR 0003)
 *
 * The mosque's admin sets its seasons; every staff member can read them.
 * Students read theirs in the student portal.
 */

import { UserRole } from "@halaqat/types";
import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";

import { CreateSeasonDto, UpdateSeasonDto } from "./dto/season.dto";
import { SeasonsService } from "./seasons.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";

@ApiTags("Seasons")
@ApiBearerAuth("JWT-auth")
@Controller("seasons")
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.ADMIN)
export class SeasonsController {
  constructor(private readonly seasons: SeasonsService) {}

  @Get()
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR, UserRole.TEACHER, UserRole.EXAMINER)
  @ApiOperation({ summary: "The mosque's seasons, the latest start first" })
  list(@CurrentMosqueId() mosqueId: string) {
    return this.seasons.list(mosqueId);
  }

  @Post()
  @ApiOperation({ summary: "Set a season of 8 weeks from a Saturday after today" })
  create(@Body() dto: CreateSeasonDto, @CurrentMosqueId() mosqueId: string, @CurrentUser() user: { id: string }) {
    return this.seasons.create(mosqueId, user.id, dto);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Change a season (its dates only before it starts)" })
  update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateSeasonDto, @CurrentMosqueId() mosqueId: string) {
    return this.seasons.update(id, mosqueId, dto);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Remove a season that hasn't started" })
  async remove(@Param("id", ParseUUIDPipe) id: string, @CurrentMosqueId() mosqueId: string) {
    await this.seasons.remove(id, mosqueId);
  }
}
