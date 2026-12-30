/**
 * Exams Service
 *
 * Business logic for managing exams in the Quran Testing System.
 * Handles exam creation, submission, and scoring.
 */

import { ExamStatus, examRulesOf } from "@halaqat/types";
import { BadRequestException, ConflictException, Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { FindOperator, Raw, Repository } from "typeorm";

import { CreateExamDto } from "./dto/create-exam.dto";
import { SubmitExamDto } from "./dto/submit-exam.dto";
import { ExamQuestion } from "./entities/exam-question.entity";
import { Exam } from "./entities/exam.entity";
import { FULL_SCORE, questionMistakes, questionsProblem, scoreExam } from "./exam-rules";
import { dayInTimeZone, isPlausibleDay, localMidnightOf, mosqueMidnight, mosqueTimeZone } from "../common/utils/mosque-day";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { AchievementService } from "../gamification/achievement.service";
import { AchievementCriteriaType } from "../gamification/entities/achievement.entity";
import { refreshPageMemory } from "../memory/page-memory-store";
import { Mosque } from "../mosques/entities/mosque.entity";
import { RecitationMistake } from "../mushaf/entities/recitation-mistake.entity";
import { assertCanReadStudent, SessionCaller, teacherStudentIdsSql } from "../sessions/session-access";
import { StudentsService } from "../students/students.service";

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
    private studentsService: StudentsService,
    private achievementService: AchievementService,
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

    // The unscored exam the lab asks to use again, only when it is this
    // examiner's, for this student and still not scored
    const unscored = dto.reuseExamId
      ? await this.examRepository.findOne({
          where: { id: dto.reuseExamId, studentId: dto.studentId, examinerId, mosqueId, status: ExamStatus.PENDING },
        })
      : null;

    // Calculate attempt number from the scored exams of this part
    const previousAttempts = await this.examRepository.count({
      where: {
        studentId: dto.studentId,
        mosqueId,
        juzNumber: dto.juzNumber,
        status: ExamStatus.COMPLETED,
      },
    });
    const attemptNumber = previousAttempts + 1;

    const exam = unscored ?? new Exam();
    exam.studentId = dto.studentId;
    exam.examinerId = examinerId;
    // An exam with no date is today's in the mosque, like its sessions
    exam.date = dto.date
      ? localMidnightOf(await this.examDay(dto.date, mosqueId))
      : await mosqueMidnight(this.examRepository.manager, mosqueId);
    exam.notes = dto.notes ?? null;
    exam.status = ExamStatus.PENDING;
    exam.juzNumber = dto.juzNumber;
    exam.attemptNumber = attemptNumber;
    
    // Initialize scores as null
    exam.currentPartScore = null;
    exam.cumulativeScore = null;
    exam.finalScore = null;
    exam.passed = null;

    exam.testedParts = dto.testedParts ?? [];
    
    exam.mosqueId = mosqueId;

    return this.examRepository.save(exam);
  }

  /**
   * Submit what the examiner marked. Every score is worked out here from the
   * mosque's exam rules; the mistakes marked on words are kept with the exam,
   * and the pages tested update how well the student holds them.
   */
  async submitExam(examId: string, mosqueId: string, dto: SubmitExamDto): Promise<Exam> {
    const exam = await this.loadExam(examId, mosqueId);
    if (exam.status === ExamStatus.COMPLETED) {
      throw new ConflictException("Exam has already been completed");
    }
    const mosque = await this.examRepository.manager.findOneOrFail(Mosque, { where: { id: mosqueId }, select: { id: true, examRules: true } });
    const rules = examRulesOf(mosque.examRules);
    const problem = questionsProblem(rules, exam.juzNumber, dto.questions);
    if (problem) throw new BadRequestException(problem);

    const marked = dto.questions.map((q) => ({ ...q, counts: questionMistakes(q) }));
    const score = scoreExam(
      rules,
      marked.map((q) => ({ type: q.type, juzNumber: q.juzNumber, mistakes: q.counts })),
    );

    await this.examRepository.manager.transaction(async (manager) => {
      // Two sends at once: only the first one scores the exam
      const locked = await manager.findOne(Exam, { where: { id: examId, mosqueId }, lock: { mode: "pessimistic_write" } });
      if (!locked || locked.status === ExamStatus.COMPLETED) {
        throw new ConflictException("Exam has already been completed");
      }
      exam.questions = marked.map((q, i) =>
        manager.create(ExamQuestion, {
          examId,
          type: q.type,
          questionJuzNumber: q.juzNumber,
          questionText: q.questionText ?? null,
          fromPage: q.fromPage ?? null,
          toPage: q.toPage ?? null,
          mistakes: q.counts,
          mistakesCount: Object.values(q.counts).reduce((a, b) => a + (b ?? 0), 0),
          maxScore: FULL_SCORE,
          achievedScore: score.questionScores[i]!,
        }),
      );
      exam.currentPartScore = score.currentPartScore;
      exam.cumulativeScore = score.cumulativeScore;
      exam.finalScore = score.finalScore;
      exam.passed = score.passed;
      exam.status = ExamStatus.COMPLETED;
      exam.testedParts = [...new Set(dto.questions.map((q) => q.juzNumber))].sort((a, b) => a - b);
      if (dto.notes) exam.notes = dto.notes;
      await manager.save(exam);

      const words = dto.questions.flatMap((q) => q.words ?? []);
      if (words.length > 0) {
        await manager.save(
          words.map((w) =>
            manager.create(RecitationMistake, {
              examId,
              recitationId: null,
              studentId: exam.studentId,
              mosqueId,
              wordLocation: w.wordLocation,
              pageNumber: w.pageNumber,
              surahNumber: w.surahNumber,
              ayahNumber: w.ayahNumber,
              wordPosition: w.wordPosition,
              mistakeType: w.mistakeType,
              notes: w.notes ?? null,
            }),
          ),
        );
      }
      const pages = dto.questions.flatMap((q) => pagesOf(q.fromPage, q.toPage));
      await refreshPageMemory(manager, exam.studentId, mosqueId, [...new Set(pages)]);
    });
    // A lab result can hold a juz firmly enough for its badge
    this.achievementService.unlockAfterRecord([exam.studentId], [AchievementCriteriaType.JUZ_HELD]);

    return this.loadExam(examId, mosqueId);
  }

  /** The day an exam's date names: a plain day as written, a moment as the mosque's day then */
  private async examDay(date: string, mosqueId: string): Promise<string> {
    const plain = /^\d{4}-\d{2}-\d{2}$/.test(date);
    // A time without its zone could fall on either side of the mosque's midnight
    const withZone = /[Tt ].*([Zz]|[+-]\d{2}(?::?\d{2})?)$/.test(date);
    const withTime = /[Tt ]\d{2}:/.test(date);
    if (!plain && !withTime) throw new BadRequestException("The exam date is not a real day");
    if (!plain && !withZone) throw new BadRequestException("An exam time needs its time zone");
    if (!plain && Number.isNaN(Date.parse(date))) throw new BadRequestException("The exam date is not a real day");
    const day = plain ? date : dayInTimeZone(await mosqueTimeZone(this.examRepository.manager, mosqueId), new Date(date));
    if (!isPlausibleDay(day)) throw new BadRequestException("The exam date is not a real day");
    return day;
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
}

/** The pages from one to the other, both included (none without a range). */
function pagesOf(from?: number, to?: number): number[] {
  if (from === undefined || to === undefined) return [];
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
