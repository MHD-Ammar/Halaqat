import { calculateLevelFromXp, XP_LEVEL_CURVE } from "../../src/common/constants/leveling-curve";
import { getNextMultiplierTier, getStreakMultiplier } from "../../src/common/constants/streak-multiplier";

describe("calculateLevelFromXp", () => {
  it("starts at level 1 for zero or negative XP", () => {
    expect(calculateLevelFromXp(0)).toBe(1);
    expect(calculateLevelFromXp(-50)).toBe(1);
  });

  it("moves up exactly at each threshold of the curve", () => {
    XP_LEVEL_CURVE.forEach((threshold, index) => {
      expect(calculateLevelFromXp(threshold)).toBe(index + 1);
      if (threshold > 0) expect(calculateLevelFromXp(threshold - 1)).toBe(index);
    });
  });

  it("stays at the top level past the end of the curve", () => {
    expect(calculateLevelFromXp(1_000_000)).toBe(XP_LEVEL_CURVE.length);
  });
});

describe("streak multiplier", () => {
  it("gives no bonus below three days", () => {
    expect(getStreakMultiplier(2)).toMatchObject({ multiplier: 1, tier: 0 });
  });

  it("uses the highest tier reached", () => {
    expect(getStreakMultiplier(7).multiplier).toBe(1.5);
    expect(getStreakMultiplier(29).multiplier).toBe(1.8);
    expect(getStreakMultiplier(365)).toMatchObject({ multiplier: 2, tier: 4 });
  });

  it("says how many days are left to the next tier, and nothing at the top", () => {
    expect(getNextMultiplierTier(5)).toEqual({ daysNeeded: 2, nextMultiplier: "١.٥×" });
    expect(getNextMultiplierTier(30)).toBeNull();
  });
});
