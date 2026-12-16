/**
 * Exams Service
 *
 * Business logic for managing exams in the Quran Testing System.
 * Handles exam creation, submission, and scoring.
 */

import {  ExamStatus } from "@halaqat/types";
import { ConflictException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { FindOperator, Raw, Repository } from "typeorm";

import { CreateExamDto } from "./dto/create-exam.dto";
import { SubmitExamDto, ExamQuestionDto } from "./dto/submit-exam.dto";
import { ExamQuestion } from "./entities/exam-question.entity";
import { Exam } from "./entities/exam.entity";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { assertCanReadStudent, SessionCaller, teacherStudentIdsSql } from "../sessions/session-access";
import { StudentsService } from "../students/students.service";

/** Points deducted per mistake for scoring calculation */
const POINTS_PER_MISTAKE = 0.5;

/**
 * The studentId condition of the exam list: the one student asked for, and
 * for a teacher only their own students (removed ones included, as on the
 * student's own exam page).
 */
export function studentFilter(studentId?: string, teacherId?: string): string | FindOperator<string> {
  if (!teacherId) return studentId as string;
  return Raw(
    (alias) =>
      `${alias} IN (${teacherStudentIdsSql(":teacherId")})${studentId ? ` AND ${alias} = :studentId` : ""}`,
    { teacherId, studentId },
  );
}

@Injectable()
export class ExamsService {
  constructor(
    @InjectRepository(Exam)
    private examRepository: Repository<Exam>,
    @InjectRepository(ExamQuestion)
    private examQuestionRepository: Repository<ExamQuestion>,
    private studentsService: StudentsService,
  ) {}

  /**
   * Create a new exam session
   *
   * @param examinerId - ID of the examiner creating the exam
   * @param dto - CreateExamDto with student ID and optional date/notes
   * @param mosqueId - The caller's mosque; the student must belong to it
   * @returns The created exam
   */
  async createExam(
    examinerId: string,
    dto: CreateExamDto,
    mosqueId: string,
  ): Promise<Exam> {
    // The student must be in the examiner's mosque (404 otherwise)
    await this.studentsService.findOne(dto.studentId, mosqueId);

    // Calculate attempt number
    const previousAttempts = await this.examRepository.count({
      where: {
        studentId: dto.studentId,
        mosqueId,
        juzNumber: dto.juzNumber,
      },
    });
    const attemptNumber = previousAttempts + 1;

    const exam = new Exam();
    exam.studentId = dto.studentId;
    exam.examinerId = examinerId;
    exam.date = dto.date ? new Date(dto.date) : new Date();
    exam.notes = dto.notes ?? null;
    exam.status = ExamStatus.PENDING;
    exam.juzNumber = dto.juzNumber;
    exam.attemptNumber = attemptNumber;
    
    // Initialize scores as null
    exam.currentPartScore = null;
    exam.cumulativeScore = null;
    exam.finalScore = null;
    exam.passed = null;

    if (dto.testedParts) {
      exam.testedParts = dto.testedParts;
    }
    
    exam.mosqueId = mosqueId;

    return this.examRepository.save(exam);
  }

  /**
   * Submit an exam with questions and calculate the final score
   */
  async submitExam(examId: string, mosqueId: string, dto: SubmitExamDto): Promise<Exam> {
    const exam = await this.loadExam(examId, mosqueId);

    if (exam.status === ExamStatus.COMPLETED) {
      throw new ConflictException("Exam has already been completed");
    }

    // Create question entities
    const questionEntities = dto.questions.map((q) => {
      const entity = this.calculateQuestionScore(examId, q);
      // Explicitly link the relation for safety, though cascade should handle it
      entity.exam = exam;
      return entity;
    });

    // Assign to exam to trigger cascade save
    exam.questions = questionEntities;
    
    // NOTE: We do not call examQuestionRepository.save() here.
    // The final examRepository.save(exam) will handle it due to cascade: true.

    // Update Scores
    exam.currentPartScore = dto.currentPartScore ?? null;
    exam.cumulativeScore = dto.cumulativeScore ?? null;
    exam.finalScore = dto.finalScore ?? null;
    
    exam.status = ExamStatus.COMPLETED;
    
    if (dto.notes) {
      exam.notes = dto.notes;
    }
    if (dto.testedParts) {
      exam.testedParts = dto.testedParts;
    }
    if (dto.passed !== undefined) {
      exam.passed = dto.passed;
    } else if (exam.finalScore !== null) {
      // Fallback: Pass if final score >= 70
       exam.passed = exam.finalScore >= 70;
    }

    return this.examRepository.save(exam);
  }

  /**
   * Find an exam by ID with all relations
   */
  async findOne(id: string, mosqueId: string, caller: SessionCaller): Promise<Exam> {
    const exam = await this.loadExam(id, mosqueId);
    // A teacher only reads exams of their own students (403)
    await assertCanReadStudent(this.examRepository.manager, exam.studentId, mosqueId, caller);
    return exam;
  }

  /** The exam with its student, examiner and questions, for a caller already checked. */
  private loadExam(id: string, mosqueId: string): Promise<Exam> {
    return findInMosqueOrFail(this.examRepository, id, mosqueId, "Exam", {
      student: true,
      examiner: true,
      questions: true,
    });
  }

  /**
   * Find all exams for a student
   */
  async findByStudent(studentId: string, mosqueId: string, caller: SessionCaller): Promise<Exam[]> {
    // 404 outside the caller's mosque, 403 for another teacher's student;
    // a removed student keeps their exam history
    await assertCanReadStudent(this.examRepository.manager, studentId, mosqueId, caller);
    return this.examRepository.find({
      where: { studentId, mosqueId },
      relations: ["examiner"],
      order: { date: "DESC" },
    });
  }

  /**
   * Find all exams with optional filters
   */
  async findAll(
    mosqueId: string,
    teacherId: string | undefined,
    studentId?: string,
    juzNumber?: number,
  ): Promise<Exam[]> {
    return this.examRepository.find({
      where: {
        mosqueId,
        ...(studentId || teacherId ? { studentId: studentFilter(studentId, teacherId) } : {}),
        ...(juzNumber ? { juzNumber } : {}),
      },
      relations: ["examiner"],
      order: { date: "DESC" },
    });
  }

  /**
   * Search students for exam (scoped by mosque)
   */
  async searchStudents(term: string, mosqueId: string) {
    if (!term) return [];
    
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(term);
    
    if (isUuid) {
      try {
        return [await this.studentsService.findOne(term, mosqueId)];
      } catch {
        return [];
      }
    }

    const result = await this.studentsService.findAll(
      { search: term, limit: 10, page: 1 }, 
      mosqueId
    );
    return result.data;
  }

  /**
   * Get student's exam card (history grouped by Part/Juz)
   * Returns a grid structure: 30 items for 30 Juz
   */
  async getStudentExamCard(studentId: string, mosqueId: string, caller: SessionCaller) {
    // 404 outside the caller's mosque, 403 for another teacher's student;
    // a removed student keeps their exam history
    await assertCanReadStudent(this.examRepository.manager, studentId, mosqueId, caller);

    const exams = await this.examRepository.find({
      where: { studentId, mosqueId },
      order: { date: "DESC" }, // Newest first
    });

    // Initialize structure for 30 Juz
    // Shape: { 1: { juz: 1, attempts: [...] }, 2: ... }
    const card: Record<number, { juz: number; attempts: any[] }> = {};
    for (let i = 1; i <= 30; i++) {
        card[i] = { juz: i, attempts: [] };
    }

    // Populate with exam data
    for (const exam of exams) {
      // Focus on the MAIN juz tested (juzNumber)
      const juzNum = exam.juzNumber;
      if (juzNum && card[juzNum]) {
         card[juzNum].attempts.push({
             examId: exam.id,
             date: exam.date,
             score: exam.finalScore,
             passed: exam.passed, // Nullable
             attemptNumber: exam.attemptNumber,
             status: exam.passed === true ? 'PASSED' : exam.passed === false ? 'FAILED' : 'PENDING',
         });
      } else if (exam.testedParts && exam.testedParts.length > 0) {
          // Fallback for legacy data without juzNumber
          const mainPart = exam.testedParts[0];
          if (mainPart !== undefined && card[mainPart]) {
               card[mainPart].attempts.push({
                   examId: exam.id,
                   date: exam.date,
                   score: (exam as any).score ?? null, // Cast to any for legacy field
                   passed: exam.passed,
                   attemptNumber: 1, // Default for legacy
                   status: exam.passed === true ? 'PASSED' : exam.passed === false ? 'FAILED' : 'PENDING',
                   isLegacy: true
               });
          }
      }
    }

    // Sort attempts by attemptNumber ASC
    for (let i = 1; i <= 30; i++) {
        const idx = i; // storage const
        const partData = card[idx];
        if (partData && Array.isArray(partData.attempts)) {
            partData.attempts.sort((a, b) => a.attemptNumber - b.attemptNumber);
        }
    }

    // Convert to array
    return Object.values(card);
  }

  /**
   * Get recent exams conducted
   */
  async getRecentExams(mosqueId: string, limit = 5) {
    return this.examRepository.find({
      where: { status: ExamStatus.COMPLETED, mosqueId },
      relations: ["student", "examiner"],
      order: { date: "DESC", createdAt: "DESC" },
      take: limit,
    });
  }

  /**
   * Calculate achieved score for a question
   */
  private calculateQuestionScore(
    examId: string,
    dto: ExamQuestionDto,
  ): ExamQuestion {
    const deduction = dto.mistakesCount * POINTS_PER_MISTAKE;
    const achievedScore = Math.max(0, Math.round(dto.maxScore - deduction));

    const q = this.examQuestionRepository.create({
      examId,
      type: dto.type,
      questionText: dto.questionText ?? null,
      mistakesCount: dto.mistakesCount,
      maxScore: dto.maxScore,
      achievedScore,
    });
    
    if (dto.questionJuzNumber) {
        q.questionJuzNumber = dto.questionJuzNumber;
    }
    
    return q;
  }
}
