import { circleWeekdays, countComebacks, goalWeekdays, isRestDay, weekCommitment } from "../../src/commitment/commitment-rules";

// 2026-12-26 is a Saturday
const SAT = "2026-12-26";

describe("goalWeekdays", () => {
  it("takes the plan's days on which the circle meets", () => {
    // Plan: six days; circle: Saturday, Monday, Wednesday
    expect([...goalWeekdays([6, 0, 1, 2, 3, 4], [6, 1, 3])].sort()).toEqual([1, 3, 6]);
  });

  it("uses the circle's days with no plan, and the plan's days for a circle with no sessions yet", () => {
    expect([...goalWeekdays(null, [6, 1])].sort()).toEqual([1, 6]);
    expect([...goalWeekdays([0, 2], [])].sort()).toEqual([0, 2]);
    expect(goalWeekdays(null, []).size).toBe(0);
  });
});

describe("isRestDay", () => {
  it("counts both ends of a range", () => {
    const ranges = [{ startDate: "2026-12-28", endDate: "2026-12-29" }];
    expect(isRestDay("2026-12-28", ranges)).toBe(true);
    expect(isRestDay("2026-12-29", ranges)).toBe(true);
    expect(isRestDay("2026-12-30", ranges)).toBe(false);
  });
});

describe("weekCommitment", () => {
  const base = {
    day: "2026-12-29",
    studyDays: [6, 1, 3], // Saturday, Monday, Wednesday
    circleDays: [6, 0, 1, 2, 3, 4], // the circle meets every day but Friday
    restRanges: [],
    excusedDays: [],
    keptDays: [],
  };

  it("takes the goal from the plan's study days", () => {
    const week = weekCommitment({ ...base, keptDays: [SAT, "2026-12-28"] });
    expect(week).toMatchObject({ weekStart: SAT, weekEnd: "2027-01-01", goal: 3, done: 2 });
    expect(week.days.filter((d) => d.planned).map((d) => d.date)).toEqual([SAT, "2026-12-28", "2026-12-30"]);
  });

  it("leaves rest days and excused days out of the goal", () => {
    const week = weekCommitment({
      ...base,
      restRanges: [{ startDate: "2026-12-30", endDate: "2027-01-05" }],
      excusedDays: [SAT],
    });
    expect(week.goal).toBe(1);
    expect(week.days.find((d) => d.date === "2026-12-30")?.rest).toBe(true);
  });

  it("counts a make-up day but never more than the goal", () => {
    const week = weekCommitment({ ...base, keptDays: [SAT, "2026-12-27", "2026-12-28", "2026-12-30", "2026-12-31"] });
    expect(week).toMatchObject({ goal: 3, done: 3 });
  });

  it("counts only the plan's days on which the circle meets", () => {
    // The plan has six days, but the circle meets only on Saturday and Monday
    const week = weekCommitment({ ...base, studyDays: [6, 0, 1, 2, 3, 4], circleDays: [6, 1], keptDays: [SAT, "2026-12-28"] });
    expect(week).toMatchObject({ goal: 2, done: 2 });
  });

  it("uses the circle's days when there is no plan", () => {
    const week = weekCommitment({ ...base, studyDays: null, circleDays: [0], keptDays: ["2026-12-27"] });
    expect(week).toMatchObject({ goal: 1, done: 1 });
  });

  it("has nothing to keep in a week of rest", () => {
    const week = weekCommitment({ ...base, restRanges: [{ startDate: SAT, endDate: "2027-01-01" }], keptDays: [SAT] });
    expect(week).toMatchObject({ goal: 0, done: 0 });
  });
});

describe("countComebacks", () => {
  const mark = (date: string, attended: boolean) => ({ date, attended });

  it("counts each return after one absence or more", () => {
    expect(
      countComebacks([
        mark("2026-12-01", true),
        mark("2026-12-02", false),
        mark("2026-12-03", false),
        mark("2026-12-05", true),
        mark("2026-12-06", true),
        mark("2026-12-07", false),
        mark("2026-12-08", true),
      ]),
    ).toEqual({ count: 2, lastDate: "2026-12-08" });
  });

  it("has none without an absence, or while still away", () => {
    expect(countComebacks([mark("2026-12-01", true), mark("2026-12-02", true)])).toEqual({ count: 0, lastDate: null });
    expect(countComebacks([mark("2026-12-01", false)])).toEqual({ count: 0, lastDate: null });
  });
});

describe("circleWeekdays", () => {
  // 2027-01-02 is a Saturday (6), 2027-01-04 a Monday (1), 2027-01-07 a Thursday (4)
  it("drops a one-off make-up day once its weekday has come round with no session", () => {
    const days = ["2027-01-02", "2027-01-04", "2027-01-07", "2027-01-09", "2027-01-11"];
    expect(circleWeekdays(days, "2027-01-14")).toEqual([1, 4, 6]); // Thursday the 14th: may still meet today
    expect(circleWeekdays(days, "2027-01-15")).toEqual([1, 6]);
  });

  it("keeps every day of a new circle in its second week, before each day repeats", () => {
    // Met Sat, Mon and Wed of the first week; today is the second Saturday
    expect(circleWeekdays(["2027-01-02", "2027-01-04", "2027-01-06", "2027-01-09"], "2027-01-09")).toEqual([1, 3, 6]);
    expect(circleWeekdays([], "2027-01-09")).toEqual([]);
  });
});
