/**
 * Auth Controller
 *
 * Handles authentication endpoints: register, login, profile, and admin-only test.
 */

import { STREAK_BONUS_PAUSED, UserRole } from "@halaqat/types";
import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle, ThrottlerGuard } from "@nestjs/throttler";
import { instanceToPlain } from "class-transformer";

import { AuthService } from "./auth.service";
import { CurrentUser } from "./decorators/current-user.decorator";
import { Roles } from "./decorators/roles.decorator";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { StudentLoginDto } from "./dto/student-login.dto";
import { JwtAuthGuard } from "./guards/jwt-auth.guard";
import { RolesGuard } from "./guards/roles.guard";
import { loginThrottleLimit, signedInTracker, STUDENT_LOGIN_ADDRESS_FACTOR } from "../common/utils/http-config";
import { streakShownToStudent } from "../daily-challenge/daily-streak";
import { StudentsService } from "../students/students.service";
import { ChangePasswordDto } from "../users/dto/change-password.dto";
import { UpdateProfileDto } from "../users/dto/update-profile.dto";
import { UsersService } from "../users/users.service";

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
    private readonly studentsService: StudentsService,
  ) {}

  /**
   * Register a new user
   * POST /auth/register
   */
  @Post("register")
  @UseGuards(ThrottlerGuard)
  @ApiOperation({
    summary: "Register new user",
    description: "Create a new user account",
  })
  @ApiResponse({ status: 201, description: "User registered successfully" })
  @ApiResponse({
    status: 400,
    description: "Validation error or email already exists",
  })
  async register(@Body() dto: RegisterDto) {
    // authService.register now returns { accessToken, user }
    const result = await this.authService.register(
      dto.email,
      dto.password,
      dto.fullName,
      dto.phoneNumber,
      dto.inviteCode,
    );
    return {
      message: "User registered successfully",
      accessToken: result.accessToken,
      user: result.user,
    };
  }

  /**
   * Login with email and password
   * POST /auth/login
   */
  @Post("login")
  @UseGuards(ThrottlerGuard)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "User login",
    description: "Authenticate with email and password",
  })
  @ApiResponse({
    status: 200,
    description: "Login successful, returns JWT token",
  })
  @ApiResponse({ status: 401, description: "Invalid credentials" })
  async login(@Body() dto: LoginDto) {
    const user = await this.authService.validateUser(dto.email, dto.password);

    if (!user) {
      throw new UnauthorizedException("Invalid email or password");
    }

    return this.authService.login(user);
  }

  /**
   * Student login with username and password
   * POST /auth/student/login
   */
  @Post("student/login")
  @UseGuards(ThrottlerGuard)
  @Throttle({ address: { limit: () => loginThrottleLimit(process.env) * STUDENT_LOGIN_ADDRESS_FACTOR } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "Student login",
    description: "Authenticate a student with username and password",
  })
  @ApiResponse({
    status: 200,
    description: "Login successful, returns JWT token and student info",
  })
  @ApiResponse({ status: 401, description: "Invalid credentials" })
  async studentLogin(@Body() dto: StudentLoginDto) {
    return this.authService.studentLogin(dto.username, dto.password);
  }

  /**
   * Get current user profile (protected)
   * GET /auth/profile
   */
  @Get("profile")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({
    summary: "Get user profile",
    description: "Get current authenticated user's profile",
  })
  @ApiResponse({ status: 200, description: "Profile retrieved successfully" })
  @ApiResponse({
    status: 401,
    description: "Unauthorized - invalid or missing token",
  })
  async getProfile(@CurrentUser() currentUser: any) {
    // Student profile — return gamification data directly
    if (currentUser.role === UserRole.STUDENT) {
      const student = await this.studentsService.findByIdForAuth(currentUser.id);
      if (!student) throw new UnauthorizedException("Student not found");
      return {
        message: "Profile retrieved successfully",
        user: {
          id: student.id,
          name: student.name,
          role: UserRole.STUDENT,
          username: student.username,
          totalXp: student.totalXp,
          currentLevel: student.currentLevel,
          // The same streak the dashboard shows (shields and resets included)
          currentStreak: await streakShownToStudent(this.studentsService.getRepository().manager, student),
          maxStreak: STREAK_BONUS_PAUSED ? 0 : student.maxStreak,
          mosqueId: student.mosqueId,
        },
      };
    }

    const user = await this.usersService.findProfile(currentUser.id);
    return {
      message: "Profile retrieved successfully",
      // Plain object without the password hash (isPlatformOwner tells the
      // web app to show the mosque requests to approve)
      user: user ? instanceToPlain(user) : user,
    };
  }

  /**
   * Update current user profile (name, phone)
   * PATCH /auth/profile
   */
  @Patch("profile")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({
    summary: "Update profile",
    description: "Update current user's name and phone",
  })
  @ApiResponse({ status: 200, description: "Profile updated successfully" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async updateProfile(
    @CurrentUser() currentUser: any,
    @Body() dto: UpdateProfileDto,
  ) {
    const user = await this.usersService.updateProfile(currentUser.id, dto);
    return {
      message: "Profile updated successfully",
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
      },
    };
  }

  /**
   * Change password (requires current password)
   * POST /auth/change-password
   */
  @Post("change-password")
  // Checking the current password is limited per account, like logins
  @UseGuards(JwtAuthGuard, ThrottlerGuard)
  @Throttle({ default: { getTracker: (req: Record<string, unknown>) => signedInTracker(req.user) } })
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({
    summary: "Change password",
    description: "Change password with current password verification",
  })
  @ApiResponse({ status: 200, description: "Password changed successfully" })
  @ApiResponse({ status: 400, description: "Current password is incorrect" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  async changePassword(
    @CurrentUser() currentUser: any,
    @Body() dto: ChangePasswordDto,
  ) {
    await this.usersService.changePassword(
      currentUser.id,
      dto.currentPassword,
      dto.newPassword,
    );
    return {
      message: "Password changed successfully",
    };
  }

  /**
   * Admin-only test endpoint (RBAC test)
   * GET /auth/admin-only
   */
  @Get("admin-only")
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(UserRole.ADMIN)
  @ApiBearerAuth("JWT-auth")
  @ApiOperation({
    summary: "Admin test endpoint",
    description: "Test endpoint for ADMIN role verification",
  })
  @ApiResponse({ status: 200, description: "Admin access confirmed" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({ status: 403, description: "Forbidden - requires ADMIN role" })
  adminOnly(@CurrentUser() user: any) {
    return {
      message: "Welcome, Admin!",
      user,
    };
  }
}
