import { juzOfPage, juzPageRange, RecitationQuality } from "@halaqat/types";
import { Rating } from "ts-fsrs";

import {
  heldJuzCount,
  dueReviewPages,
  gradeFor,
  juzStability,
  recallAt,
  replayPage,
  stabilityLabel,
  StoredPage,
} from "../../src/memory/page-memory-rules";

const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n, 9));
const review = (quality: RecitationQuality, n: number, mistakesCount = 0) => ({ quality, mistakesCount, recitedAt: day(n) });

describe("juz pages", () => {
  it("puts each page in the juz it starts in", () => {
    expect(juzOfPage(1)).toBe(1);
    expect(juzOfPage(21)).toBe(1);
    expect(juzOfPage(22)).toBe(2);
    expect(juzOfPage(582)).toBe(30);
    expect(juzOfPage(604)).toBe(30);
    expect(juzPageRange(30)).toEqual({ from: 582, to: 604 });
    expect(juzPageRange(1)).toEqual({ from: 1, to: 21 });
  });
});

describe("gradeFor", () => {
  it("grades by quality", () => {
    expect(gradeFor(RecitationQuality.EXCELLENT, 0)).toBe(Rating.Easy);
    expect(gradeFor(RecitationQuality.VERY_GOOD, 0)).toBe(Rating.Good);
    expect(gradeFor(RecitationQuality.GOOD, 0)).toBe(Rating.Hard);
    expect(gradeFor(RecitationQuality.POOR, 0)).toBe(Rating.Again);
  });

  it("lowers the grade by one for three mistakes or more, never below forgetting", () => {
    expect(gradeFor(RecitationQuality.EXCELLENT, 3)).toBe(Rating.Good);
    expect(gradeFor(RecitationQuality.EXCELLENT, 2)).toBe(Rating.Easy);
    expect(gradeFor(RecitationQuality.POOR, 5)).toBe(Rating.Again);
  });
});

describe("replayPage", () => {
  it("has nothing for a page never recited", () => {
    expect(replayPage([])).toBeNull();
  });

  it("gives the same state whatever order the recitations come in", () => {
    const a = [review(RecitationQuality.GOOD, 0), review(RecitationQuality.EXCELLENT, 3), review(RecitationQuality.VERY_GOOD, 10)];
    expect(replayPage(a)).toEqual(replayPage([...a].reverse()));
  });

  it("counts a page as memorized only after a recitation that wasn't poor", () => {
    expect(replayPage([review(RecitationQuality.POOR, 0)])!.learned).toBe(false);
    expect(replayPage([review(RecitationQuality.POOR, 0), review(RecitationQuality.GOOD, 1)])!.learned).toBe(true);
  });

  it("holds a page longer after good reviews than after weak ones", () => {
    const strong = replayPage([review(RecitationQuality.EXCELLENT, 0), review(RecitationQuality.EXCELLENT, 5)])!;
    const weak = replayPage([review(RecitationQuality.GOOD, 0), review(RecitationQuality.GOOD, 5)])!;
    expect(strong.stability).toBeGreaterThan(weak.stability);
  });
});

describe("recallAt", () => {
  it("is full right after a recitation and falls slowly with time", () => {
    const state = replayPage([review(RecitationQuality.VERY_GOOD, 0)])!;
    expect(recallAt(state, day(0))).toBe(1);
    const soon = recallAt(state, day(2));
    const later = recallAt(state, day(20));
    expect(soon).toBeLessThan(1);
    expect(later).toBeLessThan(soon);
    expect(later).toBeGreaterThan(0);
  });
});

describe("stabilityLabel", () => {
  it("names the score", () => {
    expect(stabilityLabel(85)).toBe("stable");
    expect(stabilityLabel(84)).toBe("soon");
    expect(stabilityLabel(70)).toBe("soon");
    expect(stabilityLabel(69)).toBe("calling");
  });
});

const stored = (page: number, reviews: ReturnType<typeof review>[]): StoredPage => ({ page, ...replayPage(reviews)! });

describe("juzStability", () => {
  it("averages the memorized pages of each juz, and has no score for a juz not started", () => {
    const pages = [stored(582, [review(RecitationQuality.EXCELLENT, 0)]), stored(583, [review(RecitationQuality.POOR, 0)])];
    const juz = juzStability(pages, day(0));
    expect(juz).toHaveLength(30);
    expect(juz[29]).toMatchObject({ juz: 30, score: 100, label: "stable", learnedPages: 1, totalPages: 23 });
    expect(juz[0]).toMatchObject({ juz: 1, score: null, label: null, learnedPages: 0 });
  });
});

describe("dueReviewPages", () => {
  const pages = [
    stored(582, [review(RecitationQuality.GOOD, 0)]),
    stored(583, [review(RecitationQuality.EXCELLENT, 0), review(RecitationQuality.EXCELLENT, 8)]),
    stored(584, [review(RecitationQuality.ACCEPTABLE, 1)]),
    stored(585, [review(RecitationQuality.POOR, 0)]),
  ];

  it("gives the weakest memorized pages under the aim, up to the limit, in mushaf order", () => {
    const due = dueReviewPages(pages, day(30), 2);
    expect(due).toHaveLength(2);
    expect(due).not.toContain(585);
    expect(due).toEqual([...due].sort((a, b) => a - b));
  });

  it("gives nothing when every page is still held", () => {
    expect(dueReviewPages(pages, day(1), 5)).toEqual([]);
  });

  it("leaves out a page recited today and gives nothing with no limit", () => {
    expect(dueReviewPages(pages, day(30), 5, 0.9, () => true)).toEqual([]);
    expect(dueReviewPages(pages, day(30), 0)).toEqual([]);
  });

  it("asks for more review when the mosque's recall aim is higher", () => {
    const at = (aim: number) => dueReviewPages(pages, day(5), 5, aim).length;
    expect(at(0.97)).toBeGreaterThan(at(0.7));
    // The same pages under every aim: a higher aim only adds pages
    expect(dueReviewPages(pages, day(5), 5, 0.97)).toEqual(expect.arrayContaining(dueReviewPages(pages, day(5), 5, 0.7)));
  });
});

describe("heldJuzCount", () => {
  const juz = (learnedPages: number, totalPages: number, score: number | null) => ({
    juz: 1,
    score,
    label: null,
    learnedPages,
    totalPages,
  });

  it("counts a juz memorized in full whose stability is 85 or more", () => {
    expect(heldJuzCount([juz(20, 20, 85), juz(20, 20, 92)])).toBe(2);
  });

  it("leaves out a juz not memorized in full, or not yet firm", () => {
    expect(heldJuzCount([juz(19, 20, 99), juz(20, 20, 84), juz(0, 20, null)])).toBe(0);
  });
});
