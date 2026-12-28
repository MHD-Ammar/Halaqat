import { addDays, dayInTimeZone, daysBetween, isRealDay, weekdayOf, weekStartOf } from "../../src/common/utils/mosque-day";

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

describe("calendar days", () => {
  it("moves across month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(daysBetween("2026-12-26", "2027-01-02")).toBe(7);
    expect(daysBetween("2027-01-02", "2026-12-26")).toBe(-7);
  });

  it("knows a real day from a made-up one", () => {
    expect(isRealDay("2028-02-29")).toBe(true);
    expect(isRealDay("2027-02-29")).toBe(false);
    expect(isRealDay("2027-1-5")).toBe(false);
    expect(isRealDay("tomorrow")).toBe(false);
  });

  it("starts a mosque week on Saturday", () => {
    expect(weekdayOf("2026-12-26")).toBe(6);
    expect(weekStartOf("2026-12-26")).toBe("2026-12-26"); // a Saturday
    expect(weekStartOf("2026-12-31")).toBe("2026-12-26"); // a Thursday
    expect(weekStartOf("2027-01-01")).toBe("2026-12-26"); // a Friday
    expect(weekStartOf("2027-01-02")).toBe("2027-01-02"); // the next Saturday
  });
});
