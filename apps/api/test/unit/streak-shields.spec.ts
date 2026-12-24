import { getStreakMultiplier, STREAK_BONUS_PAUSED, streakBonusFor } from "../../src/common/constants/streak-multiplier";
import { checkChallengeDate, dayInTimeZone, standingStreak } from "../../src/daily-challenge/daily-streak";
import {
  dayAfter,
  earnsShield,
  hasShieldRoom,
  isValidShieldPack,
  MAX_STREAK_SHIELDS,
  missedDaysBetween,
  nextStreak,
  shieldsInItem,
  shieldsInUse,
  usableShields,
} from "../../src/gamification/streak-shields";

describe("dayAfter", () => {
  it("gives the next calendar day across month and year ends", () => {
    expect(dayAfter("2026-03-09")).toBe("2026-03-10");
    expect(dayAfter("2026-02-28")).toBe("2026-03-01");
    expect(dayAfter("2028-02-28")).toBe("2028-02-29");
    expect(dayAfter("2026-12-31")).toBe("2027-01-01");
  });
});

describe("missedDaysBetween", () => {
  it("counts the whole days in between", () => {
    expect(missedDaysBetween("2026-03-01", "2026-03-02")).toBe(0);
    expect(missedDaysBetween("2026-03-01", "2026-03-03")).toBe(1);
    expect(missedDaysBetween("2026-02-27", "2026-03-02")).toBe(2);
  });
});

describe("nextStreak", () => {
  const today = "2026-03-10";

  it("starts at 1 with no earlier submission", () => {
    expect(nextStreak({ last: null, today, shields: 3 })).toEqual({ streak: 1, shieldsUsed: 0 });
  });

  it("goes up by one the day after, using no shield", () => {
    expect(nextStreak({ last: { date: "2026-03-09", streak: 4 }, today, shields: 2 })).toEqual({ streak: 5, shieldsUsed: 0 });
  });

  it("uses one shield for one missed day", () => {
    expect(nextStreak({ last: { date: "2026-03-08", streak: 4 }, today, shields: 1 })).toEqual({ streak: 5, shieldsUsed: 1 });
  });

  it("uses one shield per missed day", () => {
    expect(nextStreak({ last: { date: "2026-03-07", streak: 4 }, today, shields: 3 })).toEqual({ streak: 5, shieldsUsed: 2 });
  });

  it("starts again and keeps the shields when they can't cover every missed day", () => {
    expect(nextStreak({ last: { date: "2026-03-07", streak: 4 }, today, shields: 1 })).toEqual({ streak: 1, shieldsUsed: 0 });
  });
});

describe("earnsShield", () => {
  it("gives a shield at the reward streaks while under the maximum", () => {
    expect(earnsShield(7, 0)).toBe(true);
    expect(earnsShield(8, 0)).toBe(false);
    expect(earnsShield(14, MAX_STREAK_SHIELDS)).toBe(false);
  });
});

describe("shield shop items", () => {
  it("counts a pack's shields, at least one", () => {
    expect(shieldsInItem("2")).toBe(2);
    expect(shieldsInItem("0")).toBe(1);
    expect(shieldsInItem("5")).toBe(MAX_STREAK_SHIELDS);
    expect(shieldsInItem("")).toBe(1);
    expect(shieldsInItem(null)).toBe(1);
  });

  it("only fits a pack that stays under the most shields", () => {
    expect(hasShieldRoom(MAX_STREAK_SHIELDS - 1, 1)).toBe(true);
    expect(hasShieldRoom(MAX_STREAK_SHIELDS - 1, 2)).toBe(false);
    expect(hasShieldRoom(MAX_STREAK_SHIELDS, 1)).toBe(false);
  });
});

describe("dayInTimeZone", () => {
  it("gives the date it is in that time zone", () => {
    // 22:30 UTC on the 9th is already the 10th in Damascus (UTC+3)
    const now = new Date("2026-03-09T22:30:00Z");
    expect(dayInTimeZone("Asia/Damascus", now)).toBe("2026-03-10");
    expect(dayInTimeZone("UTC", now)).toBe("2026-03-09");
  });

  it("counts an unknown or empty zone as UTC", () => {
    const now = new Date("2026-03-09T22:30:00Z");
    expect(dayInTimeZone("Not/AZone", now)).toBe("2026-03-09");
    expect(dayInTimeZone(null, now)).toBe("2026-03-09");
  });
});

describe("checkChallengeDate", () => {
  const today = "2026-03-10";

  it("takes the mosque's today, or no date at all", () => {
    expect(checkChallengeDate(undefined, today)).toBe(today);
    expect(checkChallengeDate(today, today)).toBe(today);
  });

  it("refuses any other day, and dates that don't exist", () => {
    expect(() => checkChallengeDate("2026-03-09", today)).toThrow("only be recorded for today");
    expect(() => checkChallengeDate("2026-03-11", today)).toThrow("only be recorded for today");
    expect(() => checkChallengeDate("2026-02-30", today)).toThrow("localDate must be a date");
  });
});

describe("standingStreak", () => {
  const today = "2026-03-10";

  it("keeps the streak for yesterday or today", () => {
    expect(standingStreak(0, { submissionDate: "2026-03-09", streak: 4 }, today)).toBe(4);
    expect(standingStreak(0, { submissionDate: today, streak: 5 }, today)).toBe(5);
  });

  it("keeps it over missed days only with a shield for each", () => {
    expect(standingStreak(2, { submissionDate: "2026-03-07", streak: 4 }, today)).toBe(4);
    expect(standingStreak(1, { submissionDate: "2026-03-07", streak: 4 }, today)).toBe(0);
  });

  it("shows 0 with no counted submission", () => {
    expect(standingStreak(3, null, today)).toBe(0);
  });
});

describe("isValidShieldPack", () => {
  it("takes a whole number of shields from 1 to the most", () => {
    expect(isValidShieldPack("1")).toBe(true);
    expect(isValidShieldPack(String(MAX_STREAK_SHIELDS))).toBe(true);
    expect(isValidShieldPack(String(MAX_STREAK_SHIELDS + 1))).toBe(false);
    expect(isValidShieldPack("0")).toBe(false);
    expect(isValidShieldPack("2 shields")).toBe(false);
    expect(isValidShieldPack("")).toBe(false);
  });
});

describe("streakBonusFor", () => {
  it("gives no XP bonus while the streak is paused (ADR 0001)", () => {
    expect(STREAK_BONUS_PAUSED).toBe(true);
    expect(streakBonusFor(30).multiplier).toBe(1);
  });

  it("would follow the streak tiers once the streak returns", () => {
    expect(getStreakMultiplier(30).multiplier).toBe(2);
  });
});

describe("shieldsInUse", () => {
  it("sells no shields while the streak is paused", () => {
    expect(shieldsInUse(true)).toBe(false);
    expect(shieldsInUse(false)).toBe(true);
    expect(shieldsInUse()).toBe(false);
  });
});

describe("usableShields", () => {
  it("keeps no streak with shields while the streak is paused", () => {
    expect(usableShields(2, true)).toBe(2);
    expect(usableShields(null, true)).toBe(0);
    expect(usableShields(2, false)).toBe(0);
  });
});
