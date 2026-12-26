/**
 * Keeping page_memory in step with the recitations. Every write that adds a
 * recitation or changes its mistakes calls refreshPageMemory inside its own
 * transaction, so the stored state is always what a rebuild would give.
 */

import { EntityManager, In } from "typeorm";

import { PageMemory } from "./entities/page-memory.entity";
import { PageReview, replayPage, StoredPage } from "./page-memory-rules";
import { Recitation } from "../progress/entities/recitation.entity";
import { Student } from "../students/entities/student.entity";

/** Each page's recitations of one student, for the pages given (all when none). */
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
  for (const r of rows) {
    const list = byPage.get(r.pageNumber) ?? [];
    list.push({ quality: r.quality, mistakesCount: r.mistakesCount, recitedAt: r.createdAt });
    byPage.set(r.pageNumber, list);
  }
  return byPage;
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
