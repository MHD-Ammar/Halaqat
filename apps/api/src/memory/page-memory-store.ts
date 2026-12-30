/**
 * Keeping page_memory in step with the recitations. Every write that adds a
 * recitation or changes its mistakes calls refreshPageMemory inside its own
 * transaction, so the stored state is always what a rebuild would give.
 */

import { calculatePageScore, ExamStatus, MistakeCounts } from "@halaqat/types";
import { EntityManager, In } from "typeorm";

import { PageMemory } from "./entities/page-memory.entity";
import { PageReview, replayPage, StoredPage } from "./page-memory-rules";
import { mosqueTimeZone } from "../common/utils/mosque-day";
import { ExamQuestion } from "../exams/entities/exam-question.entity";
import { RecitationMistake } from "../mushaf/entities/recitation-mistake.entity";
import { Recitation } from "../progress/entities/recitation.entity";
import { Student } from "../students/entities/student.entity";

/**
 * Each page's reviews of one student, for the pages given (all when none):
 * the recitations a teacher recorded, and the pages an examiner tested. A
 * tested page is graded from the mistakes marked on it in that exam, the way
 * a recitation of the page would be.
 */
export async function pageReviews(
  manager: EntityManager,
  studentId: string,
  pages?: readonly number[],
): Promise<Map<number, PageReview[]>> {
  const rows = await manager.find(Recitation, {
    where: { studentId, ...(pages ? { pageNumber: In([...pages]) } : {}) },
    select: { pageNumber: true, quality: true, mistakesCount: true, createdAt: true },
    order: { createdAt: "ASC" },
  });
  const byPage = new Map<number, PageReview[]>();
  const add = (page: number, review: PageReview) => byPage.set(page, [...(byPage.get(page) ?? []), review]);
  for (const r of rows) add(r.pageNumber, { quality: r.quality, mistakesCount: r.mistakesCount, recitedAt: r.createdAt });
  for (const [page, review] of await examPageReviews(manager, studentId, pages)) add(page, review);
  return byPage;
}

/** The pages tested in the student's finished exams, each once per exam, graded from its mistakes. */
async function examPageReviews(
  manager: EntityManager,
  studentId: string,
  pages?: readonly number[],
): Promise<Array<[number, PageReview]>> {
  // The student's mosque's zone, read once (the student has one mosque)
  const [owner]: Array<{ mosqueId: string }> = await manager.query(
    `SELECT mosque_id AS "mosqueId" FROM student WHERE id = $1`,
    [studentId],
  );
  const tz = owner ? await mosqueTimeZone(manager, owner.mosqueId) : "UTC";
  const questions: Array<{ examId: string; fromPage: number; toPage: number; createdAt: Date }> = await manager
    .createQueryBuilder(ExamQuestion, "q")
    .innerJoin("q.exam", "e")
    // An exam typed in on a later day than it was held counts at midday of its
    // own day in the mosque's time zone; one typed in the same day keeps its time
    .select([
      "q.exam_id AS \"examId\"",
      "q.from_page AS \"fromPage\"",
      "q.to_page AS \"toPage\"",
      `CASE WHEN (q.created_at AT TIME ZONE 'UTC' AT TIME ZONE :tz)::date > e.date
            THEN (e.date + time '12:00') AT TIME ZONE :tz AT TIME ZONE 'UTC'
            ELSE q.created_at END AS "createdAt"`,
    ])
    .where("e.student_id = :studentId", { studentId, tz })
    .andWhere("e.status = :done", { done: ExamStatus.COMPLETED })
    .andWhere("q.from_page IS NOT NULL")
    .andWhere("e.deleted_at IS NULL")
    .getRawMany();
  if (questions.length === 0) return [];
  const wanted = pages ? new Set(pages) : null;
  const mistakes = await manager.find(RecitationMistake, {
    where: { studentId, examId: In([...new Set(questions.map((q) => q.examId))]) },
    select: { examId: true, pageNumber: true, mistakeType: true },
  });
  const tally = new Map<string, MistakeCounts>();
  for (const m of mistakes) {
    const key = `${m.examId}:${m.pageNumber}`;
    const counts = tally.get(key) ?? {};
    counts[m.mistakeType] = (counts[m.mistakeType] ?? 0) + 1;
    tally.set(key, counts);
  }
  const reviews: Array<[number, PageReview]> = [];
  const seen = new Set<string>();
  for (const q of questions) {
    for (let page = q.fromPage; page <= q.toPage; page++) {
      const key = `${q.examId}:${page}`;
      if ((wanted && !wanted.has(page)) || seen.has(key)) continue;
      seen.add(key);
      const quality = calculatePageScore(tally.get(key) ?? {}).suggestedQuality;
      reviews.push([page, { quality, mistakesCount: 0, recitedAt: new Date(q.createdAt) }]);
    }
  }
  return reviews;
}

/** The state of each page from its recitations, leaving out pages with none. */
export function replayPages(reviews: Map<number, PageReview[]>): StoredPage[] {
  const pages: StoredPage[] = [];
  for (const [page, list] of reviews) {
    const state = replayPage(list);
    if (state) pages.push({ page, ...state });
  }
  return pages;
}

/**
 * Replays the given pages of a student (all of them when no pages are given)
 * from their recitations and stores the result. A page left with no
 * recitation loses its row. Call it inside a transaction: the student's row
 * is locked first, so two writes for the same student replay one after the
 * other and the last one sees both.
 */
export async function refreshPageMemory(
  manager: EntityManager,
  studentId: string,
  mosqueId: string,
  pages?: readonly number[],
): Promise<void> {
  if (pages && pages.length === 0) return;
  await manager.findOne(Student, { where: { id: studentId }, withDeleted: true, lock: { mode: "pessimistic_write" }, select: { id: true } });
  const states = replayPages(await pageReviews(manager, studentId, pages));
  const kept = new Set(states.map((s) => s.page));
  const gone = pages
    ? pages.filter((p) => !kept.has(p))
    : (await manager.find(PageMemory, { where: { studentId }, select: { page: true } }))
        .map((r) => r.page)
        .filter((p) => !kept.has(p));
  if (gone.length > 0) await manager.delete(PageMemory, { studentId, page: In(gone) });
  if (states.length > 0) {
    await manager.upsert(
      PageMemory,
      states.map((s) => ({ studentId, mosqueId, ...s })),
      ["studentId", "page"],
    );
  }
}
