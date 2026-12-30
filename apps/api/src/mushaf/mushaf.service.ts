/**
 * Mushaf Service
 *
 * Business logic for persisting Mushaf reading state and recitation mistakes.
 *
 * The service is also responsible for keeping `Recitation.mistakesCount`
 * consistent with the underlying `RecitationMistake` rows. We always
 * recompute the count from the database (rather than trying to increment /
 * decrement) so that it self-heals after partial failures, manual edits, or
 * concurrent writes from multiple teachers.
 */

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, In, IsNull, Not, Repository } from "typeorm";


import { BulkCreateMistakesDto } from "./dto/bulk-create-mistakes.dto";
import { GetMistakesQueryDto } from "./dto/get-mistakes-query.dto";
import { UpdateMushafStateDto } from "./dto/update-mushaf-state.dto";
import { RecitationMistake } from "./entities/recitation-mistake.entity";
import { StudentMushafState } from "./entities/student-mushaf-state.entity";
import { AchievementService } from "../gamification/achievement.service";
import { AchievementCriteriaType } from "../gamification/entities/achievement.entity";
import { refreshPageMemory } from "../memory/page-memory-store";
import { Recitation } from "../progress/entities/recitation.entity";
import { assertCanReadStudent, SessionCaller } from "../sessions/session-access";
import { Student } from "../students/entities/student.entity";

@Injectable()
export class MushafService {
  constructor(
    @InjectRepository(StudentMushafState)
    private stateRepo: Repository<StudentMushafState>,
    @InjectRepository(RecitationMistake)
    private mistakeRepo: Repository<RecitationMistake>,
    @InjectRepository(Recitation)
    private recitationRepo: Repository<Recitation>,
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
    private achievementService: AchievementService,
  ) {}

  // ── Mushaf State ────────────────────────────────────────────────

  /**
   * Staff access to a student's mushaf: 404 outside the caller's mosque, and
   * a teacher only works with students of their own circles (403). A write
   * leaves out a removed student; a read still shows their history.
   */
  async assertCanUseStudent(
    studentId: string,
    mosqueId: string,
    caller: SessionCaller,
    options: { forWrite?: boolean } = {},
  ): Promise<void> {
    await assertCanReadStudent(this.studentRepo.manager, studentId, mosqueId, caller, options);
  }

  /**
   * Get or create the student's Mushaf state.
   * If no state exists, creates one with page 1 as default.
   */
  async getState(studentId: string): Promise<StudentMushafState> {
    let state = await this.stateRepo.findOne({ where: { studentId } });

    if (!state) {
      state = this.stateRepo.create({
        studentId,
        lastPageNumber: 1,
      });
      await this.stateRepo.save(state);
    }

    return state;
  }

  /**
   * Update the student's Mushaf reading position.
   * Upserts — creates if not exists, updates if exists.
   */
  async updateState(
    studentId: string,
    dto: UpdateMushafStateDto,
  ): Promise<StudentMushafState> {
    let state = await this.stateRepo.findOne({ where: { studentId } });

    if (!state) {
      state = this.stateRepo.create({
        studentId,
        lastPageNumber: dto.pageNumber,
        lastSurahNumber: dto.surahNumber ?? null,
        lastAyahNumber: dto.ayahNumber ?? null,
      });
    } else {
      state.lastPageNumber = dto.pageNumber;
      state.lastSurahNumber = dto.surahNumber ?? state.lastSurahNumber;
      state.lastAyahNumber = dto.ayahNumber ?? state.lastAyahNumber;
    }

    return this.stateRepo.save(state);
  }

  // ── Recitation Mistakes ─────────────────────────────────────────

  /**
   * Get all mistakes for a student, optionally filtered by page or surah.
   *
   * When `latestOnly` is set together with a `pageNumber`, only the mistakes
   * from the *most recent* recitation attempt on that page are returned. This
   * is what the Mushaf overlay uses so that re-reciting a page shows the new
   * attempt's mistakes rather than every attempt ever merged together.
   */
  async getMistakes(
    studentId: string,
    query: GetMistakesQueryDto,
  ): Promise<RecitationMistake[]> {
    const where: Record<string, unknown> = { studentId };

    if (query.pageNumber) {
      where.pageNumber = query.pageNumber;
    }
    if (query.surahNumber) {
      where.surahNumber = query.surahNumber;
    }

    const mistakes = await this.mistakeRepo.find({
      where,
      order: { createdAt: "DESC" },
    });

    if (!query.latestOnly || !query.pageNumber) {
      return mistakes;
    }

    // The latest attempt is a recitation's: mistakes marked in exams stay out
    const recited = mistakes.filter((m) => m.examId === null);
    if (recited.length === 0) return recited;

    const newest = recited[0]; // already sorted DESC by createdAt
    const latestKey = newest?.recitationId ?? null;

    if (latestKey !== null) {
      // Linked recitation: return exactly the mistakes for that attempt.
      return recited.filter((m) => m.recitationId === latestKey);
    }

    // Legacy path: the newest mistake has no recitationId. Scope to mistakes
    // within 24 hours of the newest one so we don't merge multiple historical
    // unlinked sessions into one bucket. New assessments always produce a
    // non-null recitationId, so this branch only runs for pre-linking data.
    const newestTime =
      newest?.createdAt instanceof Date
        ? newest.createdAt.getTime()
        : new Date(newest?.createdAt as unknown as string).getTime();
    const cutoff = new Date(newestTime - 24 * 60 * 60 * 1000);
    return recited.filter(
      (m) => m.recitationId === null && m.createdAt >= cutoff,
    );
  }

  /**
   * Get the recitation history for a single page: every attempt the student
   * made on that page, newest first, each with its mistakes attached.
   *
   * Attempts are grouped by `recitationId`. Mistakes that predate the
   * recitation-linking work (null recitationId) are returned under a single
   * synthetic attempt with `recitationId: null` so nothing is lost.
   */
  async getPageHistory(
    studentId: string,
    pageNumber: number,
  ): Promise<
    Array<{
      recitationId: string | null;
      recitedAt: string;
      mistakeCount: number;
      type: string | null;
      quality: string | null;
      mistakes: RecitationMistake[];
    }>
  > {
    // Query Recitation rows first — they are the authoritative list of
    // attempts. Relying only on RecitationMistake rows would miss perfect
    // recitations (zero mistakes) which still earn points and XP.
    const recitations = await this.recitationRepo.find({
      where: { studentId, pageNumber },
      order: { createdAt: "DESC" },
    });

    const recitationIds = recitations.map((r) => r.id);

    // Fetch all linked mistakes in one query, then group in memory.
    const linkedMistakes =
      recitationIds.length > 0
        ? await this.mistakeRepo.find({
            where: { recitationId: In(recitationIds) },
          })
        : [];

    const mistakesByRecitation = new Map<string, RecitationMistake[]>();
    for (const m of linkedMistakes) {
      if (!m.recitationId) continue;
      const arr = mistakesByRecitation.get(m.recitationId) ?? [];
      arr.push(m);
      mistakesByRecitation.set(m.recitationId, arr);
    }

    const attempts: Array<{
      recitationId: string | null;
      recitedAt: string;
      mistakeCount: number;
      type: string | null;
      quality: string | null;
      mistakes: RecitationMistake[];
    }> = recitations.map((r) => {
      const mistakes = mistakesByRecitation.get(r.id) ?? [];
      const recitedAt =
        r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt);
      return {
        recitationId: r.id,
        recitedAt,
        mistakeCount: mistakes.length,
        type: r.type ?? null,
        quality: r.quality ?? null,
        mistakes,
      };
    });

    // Append a synthetic entry for legacy null-recitationId mistakes if any
    // exist (mistakes recorded before recitation-linking was introduced).
    const legacyMistakes = await this.mistakeRepo.find({
      where: { studentId, pageNumber, recitationId: IsNull(), examId: IsNull() },
      order: { createdAt: "DESC" },
    });

    if (legacyMistakes.length > 0) {
      const first = legacyMistakes[0]?.createdAt;
      const recitedAt = first instanceof Date ? first.toISOString() : String(first);
      attempts.push({
        recitationId: null,
        recitedAt,
        mistakeCount: legacyMistakes.length,
        type: null,
        quality: null,
        mistakes: legacyMistakes,
      });
    }

    // ISO strings are lexicographically monotone — localeCompare sorts correctly.
    attempts.sort((a, b) => b.recitedAt.localeCompare(a.recitedAt));
    return attempts;
  }

  /**
   * Bulk-insert word-level mistakes for a recitation session.
   * Used by the Teacher Assessor.
   *
   * If `dto.recitationId` is provided, we re-derive `mistakesCount` on the
   * parent recitation row from the up-to-date set of mistakes. Counting via
   * a SQL aggregation (rather than `entities.length`) means the count stays
   * correct even if the same recitation receives mistakes through multiple
   * bulk-create calls, or if older mistakes were soft-deleted.
   */
  async bulkCreateMistakes(
    dto: BulkCreateMistakesDto,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<{ count: number; mistakes: RecitationMistake[] }> {
    // The parent recitation (if any) and the student must both be in the
    // caller's mosque, and the recitation must belong to that student.
    if (dto.recitationId) {
      const recitation = await this.recitationRepo.findOne({
        where: { id: dto.recitationId, mosqueId },
        select: ["id", "studentId", "mosqueId"],
      });
      if (!recitation) {
        throw new NotFoundException("Recitation not found");
      }
      if (recitation.studentId !== dto.studentId) {
        throw new BadRequestException(
          "Recitation does not belong to this student",
        );
      }
    }
    // Same rule as recording: the student is live and in the caller's circle
    await this.assertCanUseStudent(dto.studentId, mosqueId, caller, { forWrite: true });

    const entities = dto.mistakes.map((item) =>
      this.mistakeRepo.create({
        recitationId: dto.recitationId ?? null,
        studentId: dto.studentId,
        mosqueId,
        wordLocation: item.wordLocation,
        pageNumber: item.pageNumber,
        surahNumber: item.surahNumber,
        ayahNumber: item.ayahNumber,
        wordPosition: item.wordPosition,
        mistakeType: item.mistakeType,
        notes: item.notes ?? null,
      }),
    );

    const saved = await this.mistakeRepo.save(entities);

    if (dto.recitationId) {
      await this.syncRecitationMistakeCount(dto.recitationId);
    }

    return {
      count: saved.length,
      mistakes: saved,
    };
  }

  /**
   * Delete a single mistake by ID.
   * Soft-deletes (uses deletedAt from BaseEntity) and re-derives the
   * parent recitation's mistake count so it shrinks accordingly.
   */
  async deleteMistake(mistakeId: string, mosqueId: string, caller: SessionCaller): Promise<void> {
    const mistake = await this.mistakeRepo.findOne({
      where: { id: mistakeId, mosqueId },
    });

    if (!mistake) {
      throw new NotFoundException(`Mistake with ID ${mistakeId} not found`);
    }
    // Same rule as adding it; a removed student's history stays as it is
    await this.assertCanUseStudent(mistake.studentId, mosqueId, caller, { forWrite: true });
    // The exam's score was worked out with it, so it stays with the exam
    if (mistake.examId) throw new BadRequestException("Mistakes marked in an exam stay with the exam");

    const parentRecitationId = mistake.recitationId;
    await this.mistakeRepo.softRemove(mistake);

    if (parentRecitationId) {
      await this.syncRecitationMistakeCount(parentRecitationId);
    }
  }

  // ── Internal helpers ─────────────────────────────────────────────

  /**
   * Recompute and persist `Recitation.mistakesCount` for a single
   * recitation row. Counts only live (non-soft-deleted) mistakes. Safe to
   * call repeatedly — the operation is idempotent.
   *
   * Defensive: if the recitation row does not exist (e.g. it was deleted
   * between the bulk-create and this call) the update is a no-op rather
   * than an error, since the absence of the parent makes the count
   * meaningless anyway.
   */
  private async syncRecitationMistakeCount(
    recitationId: string,
  ): Promise<void> {
    const students = await this.recitationRepo.manager.transaction(async (manager) => {
      // Soft-deleted mistakes are left out by default
      const count = await manager.count(RecitationMistake, { where: { recitationId } });
      await manager.update(Recitation, { id: recitationId }, { mistakesCount: count });
      return this.refreshMemoryOf(manager, [recitationId]);
    });
    // A juz may now be held firmly enough for its badge
    this.achievementService.unlockAfterRecord(students, [AchievementCriteriaType.JUZ_HELD]);
  }

  /**
   * Many mistakes lower a page's grade, so the stability of those pages is
   * worked out again. Returns the students whose pages changed.
   */
  private async refreshMemoryOf(manager: EntityManager, recitationIds: string[]): Promise<string[]> {
    const recitations = await manager.find(Recitation, {
      where: { id: In(recitationIds) },
      select: { studentId: true, mosqueId: true, pageNumber: true },
    });
    const byStudent = new Map<string, { mosqueId: string; pages: Set<number> }>();
    for (const r of recitations) {
      const entry = byStudent.get(r.studentId) ?? { mosqueId: r.mosqueId, pages: new Set<number>() };
      entry.pages.add(r.pageNumber);
      byStudent.set(r.studentId, entry);
    }
    for (const [studentId, { mosqueId, pages }] of byStudent) {
      await refreshPageMemory(manager, studentId, mosqueId, [...pages]);
    }
    return [...byStudent.keys()];
  }

  /**
   * Public counterpart for callers that want to refresh counts after
   * making out-of-band changes (e.g. an admin tool that bulk-imports or
   * cleans data). Accepts a single id or an array; returns a map of
   * id → final count for verification.
   *
   * Currently unused by routes but exported via the service so
   * future modules can call it without re-implementing the SQL.
   */
  async refreshMistakeCounts(
    recitationIds: string | string[],
  ): Promise<Record<string, number>> {
    const ids = Array.isArray(recitationIds) ? recitationIds : [recitationIds];
    if (ids.length === 0) return {};

    const rows = await this.mistakeRepo
      .createQueryBuilder("m")
      .select("m.recitation_id", "recitationId")
      .addSelect("COUNT(*)::int", "count")
      .where("m.recitation_id IN (:...ids)", { ids })
      .andWhere("m.recitation_id IS NOT NULL")
      .andWhere("m.deleted_at IS NULL")
      .groupBy("m.recitation_id")
      .getRawMany<{ recitationId: string; count: number }>();

    const counts: Record<string, number> = {};
    for (const id of ids) counts[id] = 0;
    for (const r of rows) counts[r.recitationId] = r.count;

    const students = await this.recitationRepo.manager.transaction(async (manager) => {
      for (const [id, count] of Object.entries(counts)) {
        await manager.update(Recitation, { id }, { mistakesCount: count });
      }
      return this.refreshMemoryOf(manager, ids);
    });
    this.achievementService.unlockAfterRecord(students, [AchievementCriteriaType.JUZ_HELD]);

    return counts;
  }
}

// Re-exported TypeORM operators kept here so unit tests can stub them
// consistently with how the service uses them.
export { In, IsNull, Not };
