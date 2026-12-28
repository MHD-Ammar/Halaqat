/**
 * Mosques Controller
 *
 * REST API endpoints for managing mosque information.
 */

import { UserRole } from "@halaqat/types";
import {
  Controller,
  Get,
  Patch,
  Put,
  Body,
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

import { ExamRulesDto } from "./dto/exam-rules.dto";
import { UpdateMosqueDto } from "./dto/update-mosque.dto";
import { MosquesService } from "./mosques.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";

@ApiTags("Mosques")
@ApiBearerAuth("JWT-auth")
@Controller("mosques")
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
export class MosquesController {
  constructor(private readonly mosquesService: MosquesService) {}

  /**
   * Get the current user's mosque details
   * GET /api/mosques/my-mosque
   */
  @Get("my-mosque")
  @ApiOperation({
    summary: "Get my mosque",
    description: "Get the current user's mosque information",
  })
  @ApiResponse({ status: 200, description: "Mosque details" })
  async getMyMosque(@CurrentMosqueId() mosqueId: string) {
    const mosque = await this.mosquesService.findById(mosqueId);
    return {
      message: "Mosque retrieved successfully",
      data: mosque,
    };
  }

  /**
   * Update the current user's mosque
   * PATCH /api/mosques/my-mosque
   */
  @Patch("my-mosque")
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Update my mosque",
    description: "Update the current user's mosque information (Admin only)",
  })
  @ApiResponse({ status: 200, description: "Mosque updated successfully" })
  @ApiResponse({ status: 400, description: "Validation error" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  @ApiResponse({ status: 404, description: "Mosque not found" })
  async updateMyMosque(
    @CurrentMosqueId() mosqueId: string,
    @Body() dto: UpdateMosqueDto,
  ) {
    const mosque = await this.mosquesService.updateMosque(mosqueId, dto);
    return {
      message: "Mosque updated successfully",
      data: mosque,
    };
  }

  /** GET /api/mosques/my-mosque/exam-rules: how the mosque scores its exams */
  @Get("my-mosque/exam-rules")
  @Roles(UserRole.ADMIN, UserRole.EXAMINER, UserRole.TEACHER, UserRole.SUPERVISOR)
  @ApiOperation({ summary: "My mosque's exam rules" })
  getExamRules(@CurrentMosqueId() mosqueId: string) {
    return this.mosquesService.examRules(mosqueId);
  }

  /** PUT /api/mosques/my-mosque/exam-rules: set how the mosque scores its exams (admin) */
  @Put("my-mosque/exam-rules")
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: "Set my mosque's exam rules" })
  setExamRules(@CurrentMosqueId() mosqueId: string, @Body() dto: ExamRulesDto) {
    return this.mosquesService.setExamRules(mosqueId, dto);
  }
}
