import {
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
  weekStartSaturday,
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
    expect(locked.wrongCodes).toBe(MAX_WRONG_CODES);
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

describe("weekStartSaturday", () => {
  it("is the Saturday on or before the date", () => {
    expect(weekStartSaturday("2026-12-26")).toBe("2026-12-26"); // a Saturday
    expect(weekStartSaturday("2026-12-31")).toBe("2026-12-26"); // a Thursday
    expect(weekStartSaturday("2027-01-01")).toBe("2026-12-26"); // a Friday
  });
});

describe("parentTracker", () => {
  it("counts report opens per link, whatever the address", () => {
    expect(parentTracker({ token: "abc" })).toBe("parent|abc");
    expect(parentTracker({})).toBe("parent|");
    expect(parentTracker(undefined)).toBe("parent|");
  });
});
