/**
 * Parent Access Controller
 *
 * Staff routes to make, stop and annotate a student's parent link, and the
 * public route a parent uses to open the weekly report.
 */

import { UserRole } from "@halaqat/types";
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";

import { OpenReportDto, TeacherNoteDto } from "./dto/parent-access.dto";
import { parentTracker } from "./parent-access-rules";
import { ParentAccessService } from "./parent-access.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";

@ApiTags("Parent report")
@Controller()
export class ParentAccessController {
  constructor(private readonly access: ParentAccessService) {}

  @Get("parent-access/student/:studentId")
  @ApiBearerAuth("JWT-auth")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({ summary: "A student's parent link and the teacher's note" })
  info(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.access.info(studentId, mosqueId, user);
  }

  @Post("parent-access/student/:studentId")
  @ApiBearerAuth("JWT-auth")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @ApiOperation({ summary: "Make a new parent link and code (the old one stops working)" })
  issue(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.access.issue(studentId, mosqueId, user);
  }

  @Delete("parent-access/student/:studentId")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth("JWT-auth")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @ApiOperation({ summary: "Stop a student's parent link" })
  revoke(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.access.revoke(studentId, mosqueId, user);
  }

  @Put("parent-access/student/:studentId/note")
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth("JWT-auth")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.TEACHER, UserRole.ADMIN)
  @ApiOperation({ summary: "The teacher's note for the parents" })
  setNote(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @Body() dto: TeacherNoteDto,
  ) {
    return this.access.setNote(studentId, mosqueId, user, dto.note);
  }

  /**
   * Public: a parent opens the report with the link's secret and the code (or
   * their device's key). A few wrong codes in a row lock the link.
   */
  @Post("parent/report")
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  // Counted per link, not per address: many families share one address (the
  // mosque's Wi-Fi, a mobile network), and wrong codes lock the link anyway
  @Throttle({ default: { limit: 30, getTracker: (req: Record<string, unknown>) => parentTracker(req.body) } })
  @ApiOperation({ summary: "A parent opens their child's weekly report" })
  open(@Body() dto: OpenReportDto) {
    return this.access.open(dto);
  }
}
