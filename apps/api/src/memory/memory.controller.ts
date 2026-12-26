/**
 * Memory Controller
 *
 * Staff read a student's stability map: each juz from 0 to 100 and each
 * memorized page. Students read their own through the student portal.
 */

import { UserRole } from "@halaqat/types";
import { Controller, Get, Param, ParseUUIDPipe, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";

import { MemoryService } from "./memory.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";

@ApiTags("Memory")
@ApiBearerAuth("JWT-auth")
@Controller("memory")
@UseGuards(JwtAuthGuard, RolesGuard)
export class MemoryController {
  constructor(private readonly memory: MemoryService) {}

  @Get("student/:studentId")
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({ summary: "A student's stability map" })
  forStudent(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.memory.mapForStaff(studentId, mosqueId, user);
  }
}
