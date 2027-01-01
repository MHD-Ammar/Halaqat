/**
 * Users Controller
 *
 * REST API endpoints for managing users.
 * Provides user listing with optional role filtering.
 */

import { UserRole } from "@halaqat/types";
import {
  BadRequestException,
  Body,
  ClassSerializerInterceptor,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
  ApiParam,
} from "@nestjs/swagger";

import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import { UsersService } from "./users.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { MAX_QUERY_LIMIT, MAX_QUERY_PAGE, queryInt } from "../common/utils/query-int";

@ApiTags("Users")
@ApiBearerAuth("JWT-auth")
@Controller("users")
@UseInterceptors(ClassSerializerInterceptor)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * Get all users with optional role filter (Admin only)
   * GET /api/users?role=TEACHER
   */
  @Get()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.SUPERVISOR)
  @ApiOperation({
    summary: "List users",
    description: "Get all users with optional role filter (Admin only)",
  })
  @ApiQuery({
    name: "role",
    required: false,
    enum: UserRole,
    description: "Filter by role",
  })
  @ApiQuery({ name: "page", required: false, type: Number })
  @ApiQuery({ name: "limit", required: false, type: Number })
  @ApiResponse({ status: 200, description: "List of users" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  findAll(
    @CurrentMosqueId() mosqueId: string,
    @Query("role") role?: UserRole,
    @Query("page") page?: string,
    @Query("limit") limit?: string,
  ) {
    const pageNum = queryInt(page, 1, MAX_QUERY_PAGE);
    const limitNum = queryInt(limit, 20, MAX_QUERY_LIMIT);

    return this.usersService.findAll(pageNum, limitNum, role, mosqueId);
  }

  /**
   * Create a new user (Admin only)
   * POST /api/users
   */
  @Post()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Create user",
    description: "Create a new user (Admin only)",
  })
  @ApiResponse({ status: 201, description: "User created successfully" })
  @ApiResponse({ status: 400, description: "Validation error or email exists" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  async create(
    @Body() createUserDto: CreateUserDto,
    @CurrentMosqueId() mosqueId: string,
  ) {
    // New users always join the admin's own mosque.
    createUserDto.mosqueId = mosqueId;

    const user = await this.usersService.create(createUserDto);
    return {
      message: "User created successfully",
      data: user,
    };
  }

  /**
   * Update user (Admin only)
   * PATCH /api/users/:id
   */
  @Patch(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Update user",
    description: "Update user details (Admin only)",
  })
  @ApiParam({ name: "id", description: "User UUID" })
  @ApiResponse({ status: 200, description: "User updated successfully" })
  @ApiResponse({ status: 404, description: "User not found" })
  @ApiResponse({ status: 409, description: "Email already in use" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  async update(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() updateUserDto: UpdateUserDto,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() caller: { id: string },
  ) {
    // An admin can't take away their own admin role (the mosque could be left with none)
    if (id === caller.id && updateUserDto.role && updateUserDto.role !== UserRole.ADMIN) {
      throw new BadRequestException("You can't change your own role");
    }
    const user = await this.usersService.update(id, mosqueId, updateUserDto);
    return {
      message: "User updated successfully",
      data: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        phoneNumber: user.phoneNumber,
        role: user.role,
      },
    };
  }

  /**
   * Reset user password (Admin only)
   * PATCH /api/users/:id/reset-password
   */
  @Patch(":id/reset-password")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Reset user password",
    description: "Reset a user's password (Admin only)",
  })
  @ApiResponse({ status: 200, description: "Password reset successfully" })
  @ApiResponse({ status: 404, description: "User not found" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  async resetPassword(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { password: string },
    @CurrentMosqueId() mosqueId: string,
  ) {
    if (!body.password || body.password.length < 6) {
      throw new BadRequestException("Password must be at least 6 characters");
    }

    await this.usersService.adminResetPassword(id, mosqueId, body.password);
    return {
      message: "Password reset successfully",
    };
  }

  /**
   * Delete user (Admin only)
   * DELETE /api/users/:id
   */
  @Delete(":id")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiOperation({
    summary: "Delete user",
    description: "Permanently delete a user (Admin only)",
  })
  @ApiParam({ name: "id", description: "User UUID" })
  @ApiResponse({ status: 200, description: "User deleted successfully" })
  @ApiResponse({ status: 404, description: "User not found" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  async remove(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() caller: { id: string },
  ) {
    if (id === caller.id) throw new BadRequestException("You can't remove your own account");
    await this.usersService.delete(id, mosqueId);
    return {
      message: "User deleted successfully",
    };
  }
}

