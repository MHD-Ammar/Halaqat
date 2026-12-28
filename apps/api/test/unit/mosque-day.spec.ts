import { dayInTimeZone } from "../../src/common/utils/mosque-day";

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
