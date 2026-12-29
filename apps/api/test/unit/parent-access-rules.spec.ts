import { weekCommitment } from "../../src/commitment/commitment-rules";
import {
  parentWeekWord,
  afterWrongCode,
  isLinkToken,
  isLocked,
  isRememberKeyValid,
  LOCK_MINUTES,
  MAX_WRONG_CODES,
  newLinkToken,
  newParentCode,
  parentTracker,
  rememberKey,
  REMEMBER_DAYS,
  whatsappNumber,
} from "../../src/parent-access/parent-access-rules";

const now = new Date("2026-12-26T10:00:00Z");
const DAY = 86_400_000;

describe("links and codes", () => {
  it("makes link tokens that pass the shape check, and 6-digit codes", () => {
    const token = newLinkToken();
    expect(isLinkToken(token)).toBe(true);
    expect(newLinkToken()).not.toBe(token);
    expect(newParentCode()).toMatch(/^\d{6}$/);
    expect(isLinkToken("short")).toBe(false);
    expect(isLinkToken(`${"a".repeat(42)}/`)).toBe(false);
  });
});

describe("wrong codes", () => {
  it("locks the link every few wrong codes in a row, for a while", () => {
    expect(afterWrongCode(0, now)).toEqual({ wrongCodes: 1, lockedUntil: null });
    const locked = afterWrongCode(MAX_WRONG_CODES - 1, now);
    expect(locked.wrongCodes).toBe(0);
    expect(locked.lockedUntil?.getTime()).toBe(now.getTime() + LOCK_MINUTES * 60_000);
    expect(isLocked(locked.lockedUntil, now)).toBe(true);
    expect(isLocked(locked.lockedUntil, new Date(now.getTime() + LOCK_MINUTES * 60_000 + 1))).toBe(false);
    expect(isLocked(null, now)).toBe(false);
  });
});

describe("remembered devices", () => {
  it("accepts its own key for the same link only, and not once it's too old", () => {
    const key = rememberKey("secret", "access-1", now);
    expect(isRememberKeyValid("secret", "access-1", key, now)).toBe(true);
    expect(isRememberKeyValid("secret", "access-2", key, now)).toBe(false);
    expect(isRememberKeyValid("other-secret", "access-1", key, now)).toBe(false);
    expect(isRememberKeyValid("secret", "access-1", key, new Date(now.getTime() + (REMEMBER_DAYS + 1) * DAY))).toBe(false);
    expect(isRememberKeyValid("secret", "access-1", "1.x", now)).toBe(false);
    expect(isRememberKeyValid("secret", "access-1", undefined, now)).toBe(false);
  });
});

describe("whatsappNumber", () => {
  it("writes a Syrian local number with the country code, and keeps international ones", () => {
    expect(whatsappNumber("0999 123 456")).toBe("963999123456");
    expect(whatsappNumber("+966 50 123 4567")).toBe("966501234567");
    expect(whatsappNumber("00963999123456")).toBe("963999123456");
    expect(whatsappNumber("123")).toBeNull();
    expect(whatsappNumber(null)).toBeNull();
  });
});


describe("parentTracker", () => {
  it("counts report opens per link, whatever the address", () => {
    expect(parentTracker({ token: "abc" })).toBe("parent|abc");
    expect(parentTracker({})).toBe("parent|");
    expect(parentTracker(undefined)).toBe("parent|");
  });
});

describe("parentWeekWord", () => {
  const juz = (rows: Array<[number, number | null, number?]>) =>
    rows.map(([j, score, learned = 20]) => ({ juz: j, score, learnedPages: learned, totalPages: 20 }));
  // Sat to Mon planned; the student came Saturday and Sunday; today is Monday
  const days = (kept: boolean[], rest = false) => {
    const list = ["2027-01-02", "2027-01-03", "2027-01-04", "2027-01-05"].map((date, i) => ({
      date,
      planned: !rest,
      rest,
      kept: kept[i] ?? false,
    }));
    const goal = list.filter((d) => d.planned).length;
    return { goal, done: Math.min(goal, list.filter((d) => d.kept).length), days: list };
  };
  const today = "2027-01-04";

  it("counts the days kept and names the best-held juz and the weakest juz to review", () => {
    expect(parentWeekWord({ juz: juz([[29, 60], [30, 92], [1, null, 0]]), newPagesThisWeek: 2, week: days([true, true]), today })).toEqual({
      kept: 2,
      goal: 4,
      rest: false,
      strength: { kind: "HELD_JUZ", juz: 30 },
      step: { kind: "REVIEW_JUZ", juz: 29 },
    });
  });

  it("calls a juz held firmly only when at least half of it is memorized", () => {
    const word = parentWeekWord({ juz: juz([[30, 98, 1]]), newPagesThisWeek: 1, week: days([true, true]), today });
    expect(word.strength).toEqual({ kind: "NEW_PAGES", pages: 1 });
    expect(parentWeekWord({ juz: juz([[30, 75]]), newPagesThisWeek: 0, week: days([true, true]), today }).strength).toBeNull();
  });

  it("asks to come more only once a planned day has passed unkept", () => {
    // Saturday and Sunday kept, Monday is today: nothing missed yet
    expect(parentWeekWord({ juz: juz([[30, 80]]), newPagesThisWeek: 0, week: days([true, true]), today }).step).toEqual({ kind: "KEEP_GOING" });
    expect(parentWeekWord({ juz: juz([[30, 80]]), newPagesThisWeek: 0, week: days([true, false]), today }).step).toEqual({ kind: "COME_MORE" });
    // Goal days Sat and Sun; Sunday missed, made up on Monday (not a goal day); today is Tuesday
    const madeUp = weekCommitment({
      day: "2027-01-05",
      studyDays: [6, 0],
      circleDays: [],
      restRanges: [],
      excusedDays: [],
      keptDays: ["2027-01-02", "2027-01-04"],
    });
    expect(parentWeekWord({ juz: juz([[30, 80]]), newPagesThisWeek: 0, week: madeUp, today: "2027-01-05" }).step).toEqual({ kind: "KEEP_GOING" });
    // Missed Saturday and came today: today's own session makes up for nothing yet
    const cameToday = weekCommitment({ day: "2027-01-03", studyDays: [6, 0], circleDays: [], restRanges: [], excusedDays: [], keptDays: ["2027-01-03"] });
    expect(parentWeekWord({ juz: juz([[30, 80]]), newPagesThisWeek: 0, week: cameToday, today: "2027-01-03" }).step).toEqual({ kind: "COME_MORE" });
  });

  it("tells a rest week from a week with nothing planned", () => {
    expect(parentWeekWord({ juz: [], newPagesThisWeek: 0, week: days([], true), today })).toMatchObject({ goal: 0, rest: true, step: { kind: "KEEP_GOING" } });
    const nothing = { goal: 0, done: 0, days: days([]).days.map((d) => ({ ...d, planned: false })) };
    expect(parentWeekWord({ juz: [], newPagesThisWeek: 0, week: nothing, today })).toMatchObject({ goal: 0, rest: false });
  });
});
