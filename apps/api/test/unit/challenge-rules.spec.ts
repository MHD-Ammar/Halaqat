import { suggestedWeeklyCap } from "@halaqat/types";

import { challengeDatesProblem, challengeProgress } from "../../src/circle-challenge/challenge-rules";

describe("challengeProgress", () => {
  it("counts each student's week up to the cap", () => {
    const progress = challengeProgress(
      [
        { studentId: "a", weekStart: "2026-12-26", amount: 30 }, // a strong week, capped at 10
        { studentId: "a", weekStart: "2027-01-02", amount: 4 },
        { studentId: "b", weekStart: "2026-12-26", amount: 6 },
      ],
      10,
    );
    expect(progress.total).toBe(20);
    expect(progress.byStudent.get("a")).toBe(14);
    expect(progress.byStudent.get("b")).toBe(6);
  });

  it("has nothing for no work", () => {
    expect(challengeProgress([], 5).total).toBe(0);
  });
});

describe("suggestedWeeklyCap", () => {
  it("spreads the goal over the students and weeks, with room", () => {
    // 300 pages, 10 students, four weeks: 7.5 a week each, with room 12
    expect(suggestedWeeklyCap(300, 10, 28)).toBe(12);
  });

  it("is at least 1, even with no students yet", () => {
    expect(suggestedWeeklyCap(1, 0, 60)).toBe(1);
  });
});

describe("challengeDatesProblem", () => {
  const today = "2026-12-28";

  it("takes a challenge from today for a month", () => {
    expect(challengeDatesProblem(today, "2027-01-27", today)).toBeNull();
  });

  it("refuses dates out of order, too long, ended, or too far ahead", () => {
    expect(challengeDatesProblem("2027-01-10", "2027-01-01", today)).toMatch(/before it starts/);
    expect(challengeDatesProblem(today, "2027-03-31", today)).toMatch(/up to 62 days/);
    expect(challengeDatesProblem("2026-11-01", "2026-12-01", today)).toMatch(/past/);
    // A start before today would count work done before the goal was set
    expect(challengeDatesProblem("2026-12-20", "2027-01-20", today)).toMatch(/today or later/);
    expect(challengeDatesProblem("2028-06-01", "2028-06-30", today)).toMatch(/year ahead/);
  });
});
