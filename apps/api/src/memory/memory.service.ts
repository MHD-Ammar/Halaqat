/**
 * Reading how well students hold their pages: the stability map (each juz and
 * its pages) and the review that is due, from page_memory.
 */

import { juzPageRange } from "@halaqat/types";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Between, EntityManager, In, Repository } from "typeorm";

import { PageMemory } from "./entities/page-memory.entity";
import {
  DEFAULT_RETENTION,
  dueReviewPages,
  JuzStability,
  heldJuzCount,
  juzStability,
  recallAt,
  stabilityLabel,
  StabilityLabel,
  StoredPage,
} from "./page-memory-rules";
import { pageReviews, refreshPageMemory, replayPages } from "./page-memory-store";
import { dayInTimeZone, mosqueTimeZone } from "../common/utils/mosque-day";
import { Mosque } from "../mosques/entities/mosque.entity";
import { RecitationMistake } from "../mushaf/entities/recitation-mistake.entity";
import { assertCanReadStudent, SessionCaller } from "../sessions/session-access";
import { Student } from "../students/entities/student.entity";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;
/** How many weak pages the examiner is offered for a juz */
const WEAKEST_PAGES = 10;
/** How far back, and how many pages, "where they stumble" looks */
const STUMBLE_DAYS = 90;
const STUMBLE_PAGES = 5;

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

/** What helps an examiner pick questions in a juz */
export interface ExamHints {
  /** The juz's weakest memorized pages, weakest first (the "before the exam" list) */
  weakest: PageStability[];
  /** Pages the student stumbles on most in the last 90 days, by mistakes marked */
  stumbles: Array<{ page: number; mistakes: number }>;
}

export interface MemoryMap {
  juz: Array<JuzStability & { /** Score change since a week ago (null when either side has none) */ change: number | null }>;
  /** Memorized pages and their recall today */
  pages: PageStability[];
}

/** What working out a mosque's review needs: its day and its recall aim */
export interface ReviewSettings {
  timeZone: string | undefined;
  /** 0 to 1: a page is due once its recall falls under this */
  retention: number;
}

/** The mosque's time zone and recall aim, read each time: changing the aim needs no rebuild. */
export async function reviewSettings(manager: EntityManager, mosqueId: string): Promise<ReviewSettings> {
  const mosque = await manager.findOne(Mosque, { where: { id: mosqueId }, select: { id: true, recallAim: true } });
  return { timeZone: await mosqueTimeZone(manager, mosqueId), retention: mosque ? mosque.recallAim / 100 : DEFAULT_RETENTION };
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

  /** Juz' the student has memorized in full and holds firmly today (for the badge) */
  async heldJuz(studentId: string, now: Date = new Date()): Promise<number> {
    const rows = await this.memoryRepo.find({ where: { studentId } });
    return heldJuzCount(juzStability(rows.map(fromRow), now));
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

  /** The weakest pages of a juz and where the student stumbles, for staff who may read the student. */
  async examHints(studentId: string, juz: number, mosqueId: string, caller: SessionCaller, now: Date = new Date()): Promise<ExamHints> {
    await assertCanReadStudent(this.memoryRepo.manager, studentId, mosqueId, caller);
    const { from, to } = juzPageRange(juz);
    const rows = await this.memoryRepo.find({ where: { studentId, learned: true, page: Between(from, to) } });
    const weakest = rows
      .map(fromRow)
      .map((p) => ({ page: p.page, score: Math.round(recallAt(p, now) * 100) }))
      .sort((a, b) => a.score - b.score || a.page - b.page)
      .slice(0, WEAKEST_PAGES)
      .map((p) => ({ ...p, label: stabilityLabel(p.score) }));
    const stumbles: Array<{ page: number; mistakes: number }> = await this.memoryRepo.manager
      .createQueryBuilder(RecitationMistake, "m")
      .select("m.page_number", "page")
      .addSelect("COUNT(*)::int", "mistakes")
      .where("m.student_id = :studentId", { studentId })
      .andWhere("m.page_number BETWEEN :from AND :to", { from, to })
      .andWhere("m.created_at >= :since", { since: new Date(now.getTime() - STUMBLE_DAYS * DAY_MS) })
      .groupBy("m.page_number")
      .orderBy("mistakes", "DESC")
      .addOrderBy("m.page_number", "ASC")
      .limit(STUMBLE_PAGES)
      .getRawMany();
    return { weakest, stumbles };
  }

  /**
   * The review due for each student among the pages given (the memorized
   * pages of their plan), weakest first, up to each one's limit. Pages
   * recited on the mosque's today are left for another day; a page is due
   * once its recall falls under the mosque's recall aim.
   */
  async dueFor(
    manager: EntityManager,
    wanted: Map<string, DueRequest>,
    { timeZone, retention }: ReviewSettings,
    now: Date = new Date(),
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

  /** Rebuilds page_memory for every student from the recitations and exams; returns how many students had any. */
  async rebuildAll(): Promise<number> {
    const students = await this.memoryRepo.manager
      .createQueryBuilder(Student, "s")
      .withDeleted()
      .select(["s.id", "s.mosqueId"])
      .where(
        `EXISTS (SELECT 1 FROM recitation r WHERE r.student_id = s.id)
         OR EXISTS (SELECT 1 FROM exam e WHERE e.student_id = s.id)`,
      )
      .getMany();
    for (const s of students) {
      await this.memoryRepo.manager.transaction((manager) => refreshPageMemory(manager, s.id, s.mosqueId));
    }
    // Students left with no recitation or tested page keep no state
    await this.memoryRepo.query(
      `DELETE FROM page_memory pm
       WHERE NOT EXISTS (SELECT 1 FROM recitation r WHERE r.student_id = pm.student_id AND r.deleted_at IS NULL)
         AND NOT EXISTS (
           SELECT 1 FROM exam e JOIN exam_question q ON q.exam_id = e.id
           WHERE e.student_id = pm.student_id AND e.deleted_at IS NULL AND q.from_page IS NOT NULL)`,
    );
    return students.length;
  }
}
