import {
  dueReview,
  isStudyDay,
  memorizedPages,
  nextLesson,
  planPages,
  planProgress,
  RecitedPage,
} from "../../src/plans/plan-schedule";

const dayStr = (n: number) => `2026-12-${String(n).padStart(2, "0")}`;
const recite = (pageNumber: number, n: number, type: RecitedPage["type"] = "NEW_LESSON", quality = "GOOD"): RecitedPage => ({
  pageNumber,
  type,
  quality,
  recitedAt: new Date(`${dayStr(n)}T15:00:00Z`),
  day: dayStr(n),
});
const lessons = (...pages: number[]) => pages.map((p, i) => recite(p, i + 1));

const backward = {
  direction: "backward" as const,
  startPage: 604,
  targetPage: 600,
  newPages: 1,
  reviewPages: 2,
  studyDays: [6, 0, 1, 2, 3, 4],
};
const half = { ...backward, newPages: 0.5 };

describe("planPages", () => {
  it("walks backward from the start to the target", () => {
    expect(planPages(backward)).toEqual([604, 603, 602, 601, 600]);
  });

  it("runs forward to the end of the mushaf with no target", () => {
    const pages = planPages({ ...backward, direction: "forward", startPage: 600, targetPage: null });
    expect(pages[0]).toBe(600);
    expect(pages.at(-1)).toBe(604);
  });
});

describe("memorizedPages", () => {
  it("counts new lessons with a passing quality, not reviews or weak lessons", () => {
    const set = memorizedPages(backward, [recite(604, 1), recite(603, 2, "NEW_LESSON", "POOR"), recite(602, 3, "REVIEW")]);
    expect([...set]).toEqual([604]);
  });

  it("needs both halves of a page for a half-page plan, on one day or two", () => {
    expect([...memorizedPages(half, [recite(604, 1)])]).toEqual([]);
    expect([...memorizedPages(half, [recite(604, 1), recite(604, 1)])]).toEqual([604]);
    expect([...memorizedPages(half, [recite(604, 1), recite(604, 2)])]).toEqual([604]);
  });

  it("keeps the pages learned before a switch to half a page a day", () => {
    const recited = lessons(604, 603, 602);
    expect([...memorizedPages(half, recited)].sort()).toEqual([603, 604]);
    expect(nextLesson(half, recited)).toEqual({ pages: [602], half: "second", done: false });
  });
});

describe("nextLesson", () => {
  it("is the first page of the plan not memorized yet", () => {
    expect(nextLesson(backward, lessons(604, 603))).toEqual({ pages: [602], half: null, done: false });
  });

  it("gives two neighbouring pages in mushaf order when the plan asks for two", () => {
    expect(nextLesson({ ...backward, newPages: 2 }, lessons(604)).pages).toEqual([602, 603]);
  });

  it("stops at a memorized page so the lesson is one stretch", () => {
    expect(nextLesson({ ...backward, newPages: 3 }, lessons(604, 602)).pages).toEqual([603]);
  });

  it("gives the first half of a page, then its second half, then the next page", () => {
    expect(nextLesson(half, []).half).toBe("first");
    expect(nextLesson(half, [recite(604, 1)])).toEqual({ pages: [604], half: "second", done: false });
    expect(nextLesson(half, [recite(604, 1), recite(604, 2)])).toEqual({ pages: [603], half: "first", done: false });
  });

  it("is done when every page of the plan is memorized", () => {
    expect(nextLesson(backward, lessons(600, 601, 602, 603, 604)).done).toBe(true);
  });
});

describe("dueReview", () => {
  it("picks the memorized pages seen least recently, in mushaf order", () => {
    const recited = [...lessons(604, 603, 602), recite(604, 4, "REVIEW")];
    expect(dueReview(backward, recited, dayStr(5))).toEqual([602, 603]);
  });

  it("leaves out a page memorized today", () => {
    expect(dueReview(backward, lessons(604, 603), dayStr(2))).toEqual([604]);
  });

  it("is empty with no review in the plan or nothing memorized", () => {
    expect(dueReview({ ...backward, reviewPages: 0 }, lessons(604), dayStr(9))).toEqual([]);
    expect(dueReview(backward, [], dayStr(9))).toEqual([]);
  });

  it("leaves out pages outside the plan", () => {
    expect(dueReview(backward, lessons(10, 604), dayStr(9))).toEqual([604]);
  });
});

describe("planProgress", () => {
  it("counts memorized pages of the plan only", () => {
    expect(planProgress(backward, lessons(604, 603, 1))).toEqual({ memorized: 2, total: 5 });
  });
});

describe("isStudyDay", () => {
  it("reads the week day of the mosque's date (Friday off by default)", () => {
    expect(isStudyDay(backward, "2026-12-25")).toBe(false); // a Friday
    expect(isStudyDay(backward, "2026-12-26")).toBe(true); // a Saturday
  });
});
