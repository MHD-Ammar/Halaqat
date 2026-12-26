/**
 * Reading how well students hold their pages: the stability map (each juz and
 * its pages) and the review that is due, from page_memory.
 */

import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, In, Repository } from "typeorm";

import { PageMemory } from "./entities/page-memory.entity";
import {
  DEFAULT_RETENTION,
  dueReviewPages,
  JuzStability,
  juzStability,
  recallAt,
  stabilityLabel,
  StabilityLabel,
  StoredPage,
} from "./page-memory-rules";
import { pageReviews, refreshPageMemory, replayPages } from "./page-memory-store";
import { dayInTimeZone } from "../daily-challenge/daily-streak";
import { assertCanReadStudent, SessionCaller } from "../sessions/session-access";
import { Student } from "../students/entities/student.entity";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface PageStability {
  page: number;
  /** Recall today, 0 to 100 */
  score: number;
  label: StabilityLabel;
}

/** What one student's due review may hold: up to `limit` of these pages */
export interface DueRequest {
  limit: number;
  pages: Set<number>;
}

export interface MemoryMap {
  juz: Array<JuzStability & { /** Score change since a week ago (null when either side has none) */ change: number | null }>;
  /** Memorized pages and their recall today */
  pages: PageStability[];
}

function fromRow(row: PageMemory): StoredPage {
  return {
    page: row.page,
    stability: row.stability,
    difficulty: row.difficulty,
    state: row.state,
    reps: row.reps,
    lapses: row.lapses,
    lastReview: row.lastReview,
    learned: row.learned,
  };
}

@Injectable()
export class MemoryService {
  constructor(@InjectRepository(PageMemory) private readonly memoryRepo: Repository<PageMemory>) {}

  /** A student's stability map, for staff who may read the student. */
  async mapForStaff(studentId: string, mosqueId: string, caller: SessionCaller): Promise<MemoryMap> {
    await assertCanReadStudent(this.memoryRepo.manager, studentId, mosqueId, caller);
    return this.mapFor(studentId);
  }

  /**
   * A student's stability map: each juz today, how much the pages it already
   * held a week ago changed since then, and each memorized page.
   */
  async mapFor(studentId: string, now: Date = new Date()): Promise<MemoryMap> {
    const rows = await this.memoryRepo.find({ where: { studentId }, order: { page: "ASC" } });
    const pages = rows.map(fromRow);
    const today = juzStability(pages, now);

    // A week ago: pages not recited since keep their state; the others are
    // replayed from the recitations before then
    const weekAgo = new Date(now.getTime() - WEEK_MS);
    const recent = pages.filter((p) => p.lastReview >= weekAgo).map((p) => p.page);
    const replayed = new Map<number, StoredPage>();
    if (recent.length > 0) {
      const reviews = await pageReviews(this.memoryRepo.manager, studentId, recent);
      for (const [page, list] of reviews) {
        const earlier = list.filter((r) => r.recitedAt < weekAgo);
        for (const state of replayPages(new Map([[page, earlier]]))) replayed.set(page, state);
      }
    }
    const then = pages
      .map((p) => (p.lastReview >= weekAgo ? replayed.get(p.page) : p))
      .filter((p): p is StoredPage => !!p?.learned);
    // The same pages today, so newly memorized pages don't make it look better
    const heldThen = new Set(then.map((p) => p.page));
    const lastWeek = juzStability(then, weekAgo);
    const sameToday = juzStability(
      pages.filter((p) => heldThen.has(p.page)),
      now,
    );

    return {
      juz: today.map((j, i) => {
        const was = lastWeek[i]!.score;
        const is = sameToday[i]!.score;
        return { ...j, change: was === null || is === null ? null : is - was };
      }),
      pages: pages
        .filter((p) => p.learned)
        .map((p) => {
          const score = Math.round(recallAt(p, now) * 100);
          return { page: p.page, score, label: stabilityLabel(score) };
        }),
    };
  }

  /**
   * The review due for each student among the pages given (the memorized
   * pages of their plan), weakest first, up to each one's limit. Pages
   * recited on the mosque's today are left for another day.
   */
  async dueFor(
    manager: EntityManager,
    wanted: Map<string, DueRequest>,
    timeZone: string | undefined,
    now: Date = new Date(),
    retention: number = DEFAULT_RETENTION,
  ): Promise<Map<string, number[]>> {
    const ids = [...wanted.keys()].filter((id) => wanted.get(id)!.limit > 0 && wanted.get(id)!.pages.size > 0);
    const due = new Map<string, number[]>();
    if (ids.length === 0) return due;
    const rows = await manager.find(PageMemory, { where: { studentId: In(ids), learned: true } });
    const byStudent = new Map<string, StoredPage[]>();
    for (const row of rows) {
      const list = byStudent.get(row.studentId) ?? [];
      list.push(fromRow(row));
      byStudent.set(row.studentId, list);
    }
    const today = dayInTimeZone(timeZone, now);
    for (const id of ids) {
      const { limit, pages } = wanted.get(id)!;
      const candidates = (byStudent.get(id) ?? []).filter((p) => pages.has(p.page));
      due.set(id, dueReviewPages(candidates, now, limit, retention, (last) => dayInTimeZone(timeZone, last) >= today));
    }
    return due;
  }

  /** Rebuilds page_memory for every student from the recitations; returns how many students had any. */
  async rebuildAll(): Promise<number> {
    const students = await this.memoryRepo.manager
      .createQueryBuilder(Student, "s")
      .withDeleted()
      .select(["s.id", "s.mosqueId"])
      .where("EXISTS (SELECT 1 FROM recitation r WHERE r.student_id = s.id)")
      .getMany();
    for (const s of students) {
      await this.memoryRepo.manager.transaction((manager) => refreshPageMemory(manager, s.id, s.mosqueId));
    }
    // Students left with no recitation at all keep no state
    await this.memoryRepo.query(
      `DELETE FROM page_memory pm WHERE NOT EXISTS (
         SELECT 1 FROM recitation r WHERE r.student_id = pm.student_id AND r.deleted_at IS NULL)`,
    );
    return students.length;
  }
}
