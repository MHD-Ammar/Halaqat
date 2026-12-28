import { calculateLevelFromXp, XP_LEVEL_CURVE } from "../../src/common/constants/leveling-curve";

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
