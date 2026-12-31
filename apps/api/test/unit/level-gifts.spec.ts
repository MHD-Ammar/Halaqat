import { isAvatarFrame, LEVEL_GIFT_MAX_XP, levelGiftProblem, levelGiftXp, storeItemProblem } from "@halaqat/types";

describe("levelGiftXp", () => {
  it("takes a whole number from 1 to the cap, in Western or Arabic digits", () => {
    expect(levelGiftXp("300")).toBe(300);
    expect(levelGiftXp(" 50 ")).toBe(50);
    expect(levelGiftXp("٣٠٠")).toBe(300);
    expect(levelGiftXp("۵۰۰")).toBe(500);
    expect(levelGiftXp(String(LEVEL_GIFT_MAX_XP))).toBe(LEVEL_GIFT_MAX_XP);
  });

  it("refuses anything else, so a wrong gift is neither promised nor given", () => {
    for (const value of ["", "0", "-50", "abc", "500xp", "1.5", "1e3", "1,000", String(LEVEL_GIFT_MAX_XP + 1), null, undefined]) {
      expect(levelGiftXp(value)).toBeNull();
    }
  });
});

describe("isAvatarFrame", () => {
  it("knows only the frames the app can draw", () => {
    expect(isAvatarFrame("gold")).toBe(true);
    expect(isAvatarFrame("rainbow")).toBe(true);
    for (const value of ["default", "frame.png", "constructor", "", null]) expect(isAvatarFrame(value)).toBe(false);
  });
});

describe("levelGiftProblem", () => {
  it("names what keeps a gift from saying what it holds", () => {
    expect(levelGiftProblem("BONUS_XP", "300")).toBeNull();
    expect(levelGiftProblem("BONUS_XP", "300xp")).toBe("xp");
    expect(levelGiftProblem("AVATAR_FRAME", "gold ")).toBeNull();
    expect(levelGiftProblem("AVATAR_FRAME", "frame.png")).toBe("frame");
    expect(levelGiftProblem("TITLE", "حافظ")).toBeNull();
    expect(levelGiftProblem("TITLE", "  ")).toBe("title");
    expect(levelGiftProblem("SOMETHING", "1")).toBe("type");
  });
});

describe("storeItemProblem", () => {
  it("holds a store item to the gift's rule for what it gives", () => {
    expect(storeItemProblem("AVATAR_FRAME", "emerald")).toBeNull();
    expect(storeItemProblem("AVATAR_FRAME", "frame.png")).toBe("frame");
    expect(storeItemProblem("DOUBLE_XP", "100")).toBeNull();
    expect(storeItemProblem("DOUBLE_XP", "500xp")).toBe("xp");
    expect(storeItemProblem("TITLE", " ")).toBe("title");
    expect(storeItemProblem("REAL_WORLD", "")).toBeNull();
  });
});
