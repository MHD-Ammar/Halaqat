import { clashesWithLevelTitle, isLevelTitle } from "@halaqat/types";

import { getTitleKeyForLevel, titleAfterLevelUp } from "../../src/common/constants/student-titles";

describe("level titles", () => {
  it("picks the title of the highest level reached", () => {
    expect(getTitleKeyForLevel(1)).toBe("beginner");
    expect(getTitleKeyForLevel(4)).toBe("learner");
    expect(getTitleKeyForLevel(20)).toBe("legend");
  });

  it("upgrades a level title after a level-up", () => {
    expect(titleAfterLevelUp("beginner", 5)).toBe("diligent");
    expect(titleAfterLevelUp(null, 3)).toBe("learner");
  });

  it("keeps a title the student chose", () => {
    expect(titleAfterLevelUp("فارس الحلقة", 10)).toBe("فارس الحلقة");
  });

  it("matches stored level titles exactly", () => {
    expect(isLevelTitle("legend")).toBe(true);
    expect(isLevelTitle(" Legend ")).toBe(false);
    expect(isLevelTitle(null)).toBe(false);
  });

  it("refuses reward titles that read as a level title, ignoring case and spaces", () => {
    expect(clashesWithLevelTitle(" Legend ")).toBe(true);
    expect(clashesWithLevelTitle("RISING_HAFIZ")).toBe(true);
    expect(clashesWithLevelTitle("فارس الحلقة")).toBe(false);
    expect(clashesWithLevelTitle("")).toBe(false);
  });
});
