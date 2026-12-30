import { addDays, dayInTimeZone, daysBetween, dayStartIn, isPlausibleDay, isRealDay, knownTimeZone, localDayOf, localMidnightOf, weekdayOf, weekStartOf } from "../../src/common/utils/mosque-day";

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

describe("dayStartIn", () => {
  it("gives the moment the mosque's day starts, for timestamp columns", () => {
    expect(dayStartIn("Asia/Damascus", "2026-12-31").toISOString()).toBe("2026-12-30T21:00:00.000Z");
    expect(dayStartIn(undefined, "2026-12-31").toISOString()).toBe("2026-12-31T00:00:00.000Z");
  });

  it("follows a zone whose clock changes that day, and falls back to UTC for an unknown zone", () => {
    // New York moves its clock at 2 AM on March 8, 2026: midnight is still five hours behind UTC
    expect(dayStartIn("America/New_York", "2026-03-08").toISOString()).toBe("2026-03-08T05:00:00.000Z");
    expect(dayStartIn("Not/AZone", "2026-12-31").toISOString()).toBe("2026-12-31T00:00:00.000Z");
  });

  it("starts the day at the jump where the clock moves at midnight", () => {
    // Beirut moves from 00:00 to 01:00 on March 29, 2026 (+2 to +3): the day starts at 22:00 UTC
    const start = dayStartIn("Asia/Beirut", "2026-03-29");
    expect(dayInTimeZone("Asia/Beirut", start)).toBe("2026-03-29");
    expect(dayInTimeZone("Asia/Beirut", new Date(start.getTime() - 1))).toBe("2026-03-28");
    // And from 00:00 back to 23:00 on October 25, 2026: the day starts at the second midnight
    const back = dayStartIn("Asia/Beirut", "2026-10-25");
    expect(dayInTimeZone("Asia/Beirut", back)).toBe("2026-10-25");
    expect(dayInTimeZone("Asia/Beirut", new Date(back.getTime() - 1))).toBe("2026-10-24");
    // A day the zone skips gives an empty range
    expect(dayStartIn("Pacific/Apia", "2011-12-30").toISOString()).toBe(dayStartIn("Pacific/Apia", "2011-12-31").toISOString());
  });
});

describe("localMidnightOf", () => {
  it("gives the local midnight of the day, as a date column writes it", () => {
    const d = localMidnightOf("2026-12-31");
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours()]).toEqual([2026, 11, 31, 0]);
  });

  it("keeps a year under 100 as it is", () => {
    expect(localMidnightOf("0050-06-01").getFullYear()).toBe(50);
  });

  it("reads back as the same day", () => {
    expect(localDayOf(localMidnightOf("2026-03-08"))).toBe("2026-03-08");
  });
});

describe("knownTimeZone", () => {
  it("keeps a zone the machine knows, and gives UTC for a missing or unknown one", () => {
    expect(knownTimeZone("Asia/Damascus")).toBe("Asia/Damascus");
    expect(knownTimeZone("Asia/Damascuss")).toBe("UTC");
    expect(knownTimeZone(null)).toBe("UTC");
    // An offset reads the other way round in SQL
    expect(knownTimeZone("+03:00")).toBe("UTC");
  });
});

describe("isPlausibleDay", () => {
  it("takes a real day in the years the app can mean, written as YYYY-MM-DD", () => {
    expect(isPlausibleDay("2026-12-31")).toBe(true);
    expect(isPlausibleDay("2026-02-30")).toBe(false);
    expect(isPlausibleDay("0050-06-01")).toBe(false);
    expect(isPlausibleDay("2026-12-31xyz")).toBe(false);
  });
});
