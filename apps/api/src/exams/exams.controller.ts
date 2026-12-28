/**
 * Exams Controller
 *
 * REST API endpoints for managing exams in the Quran Testing System.
 */

import { UserRole } from "@halaqat/types";
import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  ParseUUIDPipe,
  ParseIntPipe,
  BadRequestException,
  UseGuards,
  Query,
  UseInterceptors,
  ClassSerializerInterceptor,
} from "@nestjs/common";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from "@nestjs/swagger";

import { CreateExamDto } from "./dto/create-exam.dto";
import { ExamListQueryDto } from "./dto/exam-list-query.dto";
import { SubmitExamDto } from "./dto/submit-exam.dto";
import { ExamsService } from "./exams.service";
import { CurrentMosqueId } from "../auth/decorators/current-mosque-id.decorator";
import { CurrentUser } from "../auth/decorators/current-user.decorator";
import { Roles } from "../auth/decorators/roles.decorator";
import { JwtAuthGuard } from "../auth/guards/jwt-auth.guard";
import { RolesGuard } from "../auth/guards/roles.guard";
import { MemoryService } from "../memory/memory.service";
import { teacherScope } from "../sessions/session-access";

const JUZ_RANGE = "juz must be between 1 and 30";

@ApiTags("exams")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@UseInterceptors(ClassSerializerInterceptor)
@Controller("exams")
export class ExamsController {
  constructor(
    private readonly examsService: ExamsService,
    private readonly memoryService: MemoryService,
  ) {}

  @Post()
  @Roles(UserRole.EXAMINER, UserRole.ADMIN)
  @ApiOperation({ summary: "Create a new exam session" })
  @ApiResponse({ status: 201, description: "Exam created successfully" })
  @ApiResponse({ status: 401, description: "Unauthorized" })
  @ApiResponse({
    status: 403,
    description: "Forbidden - Examiner role required",
  })
  create(
    @CurrentUser() user: { id: string },
    @CurrentMosqueId() mosqueId: string,
    @Body() createExamDto: CreateExamDto,
  ) {
    return this.examsService.createExam(user.id, createExamDto, mosqueId);
  }

  /**
   * Get all exams (with optional filters)
   */
  @Get()
  @Roles(UserRole.EXAMINER, UserRole.ADMIN, UserRole.TEACHER)
  @ApiOperation({ summary: "Get all exams with optional filters" })
  findAll(
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
    @Query() query: ExamListQueryDto,
  ) {
    return this.examsService.findAll(mosqueId, teacherScope(user), query.studentId, query.juzNumber);
  }

  /**
   * Search students for exam
   */
  @Get("search")
  @Roles(UserRole.EXAMINER, UserRole.ADMIN)
  @ApiOperation({ summary: "Search students by name or ID" })
  search(
    @Query("q") query: string,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.examsService.searchStudents(query, mosqueId);
  }

  /**
   * Get recent exams
   */
  @Get("recent")
  @Roles(UserRole.EXAMINER, UserRole.ADMIN)
  @ApiOperation({ summary: "Get recent exams" })
  getRecent(@CurrentMosqueId() mosqueId: string) {
    return this.examsService.getRecentExams(mosqueId);
  }

  /** GET /exams/student/:studentId/hints?juz=: a juz's weakest pages and where the student stumbles */
  @Get("student/:studentId/hints")
  @Roles(UserRole.EXAMINER, UserRole.ADMIN, UserRole.TEACHER, UserRole.SUPERVISOR)
  @ApiOperation({ summary: "The weakest pages of a juz and where the student stumbles, to pick questions" })
  hints(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @Query("juz", new ParseIntPipe({ exceptionFactory: () => new BadRequestException(JUZ_RANGE) })) juz: number,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    if (juz < 1 || juz > 30) throw new BadRequestException(JUZ_RANGE);
    return this.memoryService.examHints(studentId, juz, mosqueId, user);
  }

  /**
   * Get student exam card (grouped by Juz)
   */
  @Get("student/:studentId/card")
  @Roles(UserRole.EXAMINER, UserRole.ADMIN, UserRole.TEACHER)
  @ApiOperation({ summary: "Get student exam card history" })
  getStudentCard(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.examsService.getStudentExamCard(studentId, mosqueId, user);
  }

  /**
   * Submit an exam with questions and scores
   */
  @Post(":id/submit")
  @Roles(UserRole.EXAMINER, UserRole.ADMIN)
  @ApiOperation({ summary: "Submit exam with questions and scoring" })
  @ApiResponse({ status: 200, description: "Exam submitted successfully" })
  @ApiResponse({ status: 404, description: "Exam not found" })
  submit(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() submitExamDto: SubmitExamDto,
    @CurrentMosqueId() mosqueId: string,
  ) {
    return this.examsService.submitExam(id, mosqueId, submitExamDto);
  }

  /**
   * Get an exam by ID
   */
  @Get(":id")
  @Roles(UserRole.EXAMINER, UserRole.ADMIN, UserRole.TEACHER)
  @ApiOperation({ summary: "Get exam by ID" })
  @ApiResponse({ status: 200, description: "Exam found" })
  @ApiResponse({ status: 404, description: "Exam not found" })
  findOne(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.examsService.findOne(id, mosqueId, user);
  }

  /**
   * Get all exams for a student
   */
  @Get("student/:studentId")
  @Roles(UserRole.EXAMINER, UserRole.ADMIN, UserRole.TEACHER)
  @ApiOperation({ summary: "Get all exams for a student" })
  @ApiResponse({ status: 200, description: "List of student exams" })
  findByStudent(
    @Param("studentId", ParseUUIDPipe) studentId: string,
    @CurrentMosqueId() mosqueId: string,
    @CurrentUser() user: { id: string; role: UserRole },
  ) {
    return this.examsService.findByStudent(studentId, mosqueId, user);
  }
}
