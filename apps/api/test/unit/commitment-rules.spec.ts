import {
  circleWeekdays,
  countComebacks,
  countKeptWeeks,
  goalWeekdays,
  isRestDay,
  studyDaysOn,
  weekCommitment,
} from "../../src/commitment/commitment-rules";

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

describe("countKeptWeeks", () => {
  // Saturdays: 2026-12-05, 12-12, 12-19, 12-26; the circle meets on Saturdays and Mondays
  const sessions = ["2026-11-28", "2026-11-30", "2026-12-05", "2026-12-07", "2026-12-12", "2026-12-14", "2026-12-19", "2026-12-21"];
  const registerDays = sessions.map((day) => ({ day, circleId: "A", settled: true }));
  const base = { planVersions: [], registerDays, restRanges: [], excusedDays: [] as string[] };

  it("counts weeks gone by whose goal was kept in full, not the week running", () => {
    const keptDays = ["2026-12-05", "2026-12-07", "2026-12-12", "2026-12-19", "2026-12-21", "2026-12-26"];
    // Dec 5 week kept, Dec 12 week half, Dec 19 week kept; Dec 26 still running
    expect(countKeptWeeks({ ...base, today: "2026-12-28", keptDays })).toBe(2);
  });

  it("is not a streak: a week missed in between takes nothing away", () => {
    const keptDays = ["2026-12-05", "2026-12-07", "2026-12-19", "2026-12-21"];
    expect(countKeptWeeks({ ...base, today: "2026-12-28", keptDays })).toBe(2);
  });

  it("counts a week of rest as no goal, and nothing before the first mark", () => {
    const keptDays = ["2026-12-12", "2026-12-14"];
    const restRanges = [{ startDate: "2026-12-19", endDate: "2026-12-25", circleId: "A" }];
    expect(countKeptWeeks({ ...base, today: "2026-12-28", keptDays, restRanges })).toBe(1);
    expect(countKeptWeeks({ ...base, today: "2026-12-28", keptDays: [] })).toBe(0);
  });

  it("judges a week with the plan valid then, so a lighter plan later counts nothing back", () => {
    // Only Saturdays kept; the plan had Saturday and Monday until Dec 20, then Saturday alone
    const keptDays = ["2026-12-05", "2026-12-12", "2026-12-19"];
    const planVersions = [
      { from: "2026-11-01", until: "2026-12-20", studyDays: [6, 1] },
      { from: "2026-12-20", until: null, studyDays: [6] },
    ];
    // Dec 5 and Dec 12 weeks missed Monday; the Dec 19 week ends under the new plan
    expect(countKeptWeeks({ ...base, planVersions, today: "2026-12-28", keptDays })).toBe(1);
    const later = [...registerDays, { day: "2026-12-26", circleId: "A", settled: true }, { day: "2026-12-28", circleId: "A", settled: true }];
    expect(
      countKeptWeeks({ ...base, planVersions, registerDays: later, today: "2027-01-04", keptDays: [...keptDays, "2026-12-26"] }),
    ).toBe(2);
  });

  it("reads rest days of the circle the student was in that week, not another circle's", () => {
    const keptDays = ["2026-12-12", "2026-12-14"];
    const restRanges = [{ startDate: "2026-12-19", endDate: "2026-12-25", circleId: "B" }];
    // Circle B's rest isn't this student's: the Dec 19 week had a goal, missed
    expect(countKeptWeeks({ ...base, today: "2026-12-28", keptDays, restRanges })).toBe(1);
  });
});

describe("countKeptWeeks with a register nobody recorded", () => {
  it("leaves out a week with a register the teacher never recorded", () => {
    const registerDays = [
      { day: "2026-12-05", circleId: "A", settled: true },
      { day: "2026-12-07", circleId: "A", settled: false },
    ];
    // Only Saturday is known; Monday's register says nothing, so the week can't be judged
    expect(
      countKeptWeeks({ today: "2026-12-14", planVersions: [], registerDays, restRanges: [], excusedDays: [], keptDays: ["2026-12-05"] }),
    ).toBe(0);
  });
});

describe("countKeptWeeks with a register nobody recorded, off the goal", () => {
  it("doesn't wait for a register that isn't a goal day, or one the student kept", () => {
    const registerDays = [
      { day: "2026-12-05", circleId: "A", settled: true },
      // Monday isn't a study day of this plan, and Tuesday was kept by reciting
      { day: "2026-12-07", circleId: "A", settled: false },
      { day: "2026-12-08", circleId: "A", settled: false },
    ];
    const planVersions = [{ from: "2026-11-01", until: null, studyDays: [6, 2] }];
    expect(
      countKeptWeeks({
        today: "2026-12-14",
        planVersions,
        registerDays,
        restRanges: [],
        excusedDays: [],
        keptDays: ["2026-12-05", "2026-12-08"],
      }),
    ).toBe(1);
  });
});

describe("countKeptWeeks after a move to another circle", () => {
  it("judges the week by the new circle's days only, not the old circle's", () => {
    // Circle A meets Saturday and Monday; from Dec 8 the student is in circle B (Tuesday, Thursday)
    const registerDays = [
      ...["2026-11-28", "2026-11-30", "2026-12-05", "2026-12-07"].map((day) => ({ day, circleId: "A", settled: true })),
      ...["2026-12-08", "2026-12-10", "2026-12-15", "2026-12-17"].map((day) => ({ day, circleId: "B", settled: true })),
    ];
    const keptDays = ["2026-12-15", "2026-12-17"];
    expect(
      countKeptWeeks({ today: "2026-12-21", planVersions: [], registerDays, restRanges: [], excusedDays: [], keptDays }),
    ).toBe(1);
  });

  it("keeps a week with a move in the middle, judging each day by the circle the student was in then", () => {
    // Circle A (Saturday, Monday): Dec 5 attended; moved on Sunday Dec 6 to circle B (Tuesday, Thursday)
    const registerDays = [
      ...["2026-11-21", "2026-11-23", "2026-11-28", "2026-11-30", "2026-12-05"].map((day) => ({ day, circleId: "A", settled: true })),
      ...["2026-12-08", "2026-12-10"].map((day) => ({ day, circleId: "B", settled: true })),
    ];
    const keptDays = ["2026-12-05", "2026-12-08", "2026-12-10"];
    expect(
      countKeptWeeks({ today: "2026-12-14", planVersions: [], registerDays, restRanges: [], excusedDays: [], keptDays }),
    ).toBe(1);
  });
});

describe("studyDaysOn", () => {
  it("takes the version valid on the day, and null with no plan then", () => {
    const versions = [
      { from: "2026-11-01", until: "2026-12-20", studyDays: [6, 1] },
      { from: "2026-12-20", until: null, studyDays: [6] },
    ];
    expect(studyDaysOn(versions, "2026-12-19")).toEqual([6, 1]);
    expect(studyDaysOn(versions, "2026-12-20")).toEqual([6]);
    expect(studyDaysOn(versions, "2026-10-31")).toBeNull();
  });
});
