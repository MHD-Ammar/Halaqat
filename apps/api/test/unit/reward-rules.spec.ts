import { xpInWesternDigits } from "@halaqat/types";
import { BadRequestException } from "@nestjs/common";

import { assertGiftValue, assertNotLevelTitle, assertStoreValue, assertValueWithKind, trimmed } from "../../src/gamification/reward-rules";

describe("assertValueWithKind", () => {
  it("lets a change with both or neither through", () => {
    expect(() => assertValueWithKind(undefined, undefined)).not.toThrow();
    expect(() => assertValueWithKind("TITLE", "Hafiz")).not.toThrow();
  });

  it("refuses a kind without its value, even the same kind, and a value without its kind", () => {
    expect(() => assertValueWithKind("BONUS_XP", undefined)).toThrow(BadRequestException);
    expect(() => assertValueWithKind(undefined, "500")).toThrow(BadRequestException);
  });
});

describe("xpInWesternDigits", () => {
  it("stores an extra-XP number in Western digits", () => {
    expect(xpInWesternDigits("BONUS_XP", { rewardValue: "٣٠٠" }).rewardValue).toBe("300");
    expect(xpInWesternDigits("DOUBLE_XP", { rewardValue: "۵۰" }).rewardValue).toBe("50");
    expect(xpInWesternDigits("BONUS_XP", { rewardValue: " 120 " }).rewardValue).toBe("120");
  });

  it("leaves other kinds and values that aren't an XP number as they are", () => {
    expect(xpInWesternDigits("TITLE", { rewardValue: "٣٠٠" }).rewardValue).toBe("٣٠٠");
    expect(xpInWesternDigits("BONUS_XP", { rewardValue: "500xp " }).rewardValue).toBe("500xp ");
    expect(xpInWesternDigits("BONUS_XP", {})).toEqual({});
  });
});

describe("trimmed", () => {
  it("drops the spaces around a reward value and leaves a missing one", () => {
    expect(trimmed({ rewardValue: " gold " }).rewardValue).toBe("gold");
    expect(trimmed({ name: "x" })).toEqual({ name: "x" });
  });
});

describe("the reward value checks", () => {
  it("refuses a title that is already a level title, for a gift and a store item", () => {
    expect(() => assertNotLevelTitle("TITLE", "rising_hafiz")).toThrow(BadRequestException);
    expect(() => assertNotLevelTitle("TITLE", "Knight of the circle")).not.toThrow();
    expect(() => assertNotLevelTitle("BONUS_XP", "rising_hafiz")).not.toThrow();
  });

  it("refuses a gift that can't give what it says", () => {
    expect(() => assertGiftValue("BONUS_XP", "500xp")).toThrow(BadRequestException);
    expect(() => assertGiftValue("AVATAR_FRAME", "frame.png")).toThrow(BadRequestException);
    expect(() => assertGiftValue("BONUS_XP", "500")).not.toThrow();
  });

  it("checks an XP boost by the XP rule and lets any prize text through", () => {
    expect(() => assertStoreValue("DOUBLE_XP", "lots")).toThrow(BadRequestException);
    expect(() => assertStoreValue("DOUBLE_XP", "100")).not.toThrow();
    expect(() => assertStoreValue("REAL_WORLD", "a pen")).not.toThrow();
  });
});
