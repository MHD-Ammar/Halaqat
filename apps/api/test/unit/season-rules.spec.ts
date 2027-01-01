import { SEASON, seasonEndOf, seasonState, seasonsOverlap } from "@halaqat/types";

import { seasonStartProblem, seasonWeek, showsEnding } from "../../src/seasons/season-rules";

describe("season rules", () => {
  // 2027-02-06 is a Saturday
  const saturday = "2027-02-06";

  it("a season lasts 8 weeks, Saturday to Friday", () => {
    expect(seasonEndOf(saturday)).toBe("2027-04-02");
    expect(SEASON.weeks).toBe(8);
  });

  it("starts on a Saturday after today, up to a year ahead", () => {
    expect(seasonStartProblem(saturday, "2027-01-01")).toBeNull();
    expect(seasonStartProblem("2027-02-07", "2027-01-01")).toBe("A season starts on a Saturday");
    expect(seasonStartProblem(saturday, saturday)).toBe("A season starts after today");
    expect(seasonStartProblem(saturday, "2027-02-10")).toBe("A season starts after today");
    expect(seasonStartProblem("2028-02-05", "2027-01-01")).toBe("A season can start up to a year ahead");
    expect(seasonStartProblem("2027-02-30", "2027-01-01")).toBe("A season's start must be a real date");
  });

  it("two seasons overlap when they share a day", () => {
    expect(seasonsOverlap(saturday, "2027-03-27")).toBe(true);
    expect(seasonsOverlap(saturday, "2027-04-03")).toBe(false);
    expect(seasonsOverlap("2026-12-12", saturday)).toBe(false);
    expect(seasonsOverlap("2026-12-19", saturday)).toBe(true);
  });

  it("counts the week of the season from 1 to 8", () => {
    expect(seasonWeek(saturday, saturday)).toBe(1);
    expect(seasonWeek(saturday, "2027-02-12")).toBe(1);
    expect(seasonWeek(saturday, "2027-02-13")).toBe(2);
    expect(seasonWeek(saturday, "2027-04-02")).toBe(8);
  });

  it("is upcoming, running, then ended", () => {
    const end = seasonEndOf(saturday);
    expect(seasonState(saturday, end, "2027-02-05")).toBe("upcoming");
    expect(seasonState(saturday, end, saturday)).toBe("running");
    expect(seasonState(saturday, end, end)).toBe("running");
    expect(seasonState(saturday, end, "2027-04-03")).toBe("ended");
  });

  it("shows the ending for a week after the last day", () => {
    const end = seasonEndOf(saturday);
    expect(showsEnding(end, end)).toBe(false);
    expect(showsEnding(end, "2027-04-03")).toBe(true);
    expect(showsEnding(end, "2027-04-09")).toBe(true);
    expect(showsEnding(end, "2027-04-10")).toBe(false);
  });
});
