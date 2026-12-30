import {
  compareStandings,
  LEAGUE_DAILY_CAP,
  leagueDayPoints,
  leagueView,
  podiumCount,
  promotionCount,
  settleTable,
  type Standing,
} from "../../src/gamification/league-view";

const rows = ["a", "b", "c", "d", "e"].map((id, i) => ({ id, weeklyXp: 50 - i * 10 }));

describe("leagueView", () => {
  it("shows the first three and the student's own place below them", () => {
    const view = leagueView(rows, "e");
    expect(view.top.map((r) => `${r.id}${r.rank}`)).toEqual(["a1", "b2", "c3"]);
    expect(view.me).toEqual({ id: "e", weeklyXp: 10, rank: 5 });
  });

  it("finds the student on the podium too, and has no place for a student who isn't in the league", () => {
    expect(leagueView(rows, "b").me).toEqual({ id: "b", weeklyXp: 40, rank: 2 });
    expect(leagueView(rows, "x").me).toBeNull();
    expect(leagueView([], "a")).toEqual({ top: [], me: null });
  });

  it("keeps places without points and the table's last place off the podium", () => {
    const small = [
      { id: "a", weeklyXp: 80 },
      { id: "b", weeklyXp: 0 },
      { id: "c", weeklyXp: 0 },
    ];
    expect(leagueView(small, "c").top.map((r) => r.id)).toEqual(["a"]);
    // No points this week: no place, never the bottom
    expect(leagueView(small, "c").me).toBeNull();
    const three = [
      { id: "a", weeklyXp: 40 },
      { id: "b", weeklyXp: 20 },
      { id: "c", weeklyXp: 5 },
    ];
    expect(leagueView(three, "a").top.map((r) => r.id)).toEqual(["a", "b"]);
  });
});

describe("podiumCount", () => {
  it("counts places with points, three at most, and keeps the last of three or fewer off", () => {
    expect(podiumCount([50, 40, 30, 20])).toBe(3);
    expect(podiumCount([50, 40, 30])).toBe(2);
    expect(podiumCount([50, 40, 30, 0])).toBe(2);
    expect(podiumCount([50, 40, 0])).toBe(1);
    expect(podiumCount([50, 0, 0])).toBe(1);
    expect(podiumCount([50])).toBe(1);
    expect(podiumCount([0, 0])).toBe(0);
  });
});

describe("leagueDayPoints", () => {
  it("brings a day's XP up to the daily cap", () => {
    expect(leagueDayPoints(40)).toBe(40);
    expect(leagueDayPoints(LEAGUE_DAILY_CAP + 50)).toBe(LEAGUE_DAILY_CAP);
    expect(leagueDayPoints(-5)).toBe(0);
  });
});

describe("promotionCount", () => {
  it("moves up at most half of those with points, within the podium and the slots", () => {
    expect(promotionCount([90, 60, 40, 30, 20, 10], 10, false)).toBe(3);
    expect(promotionCount([90, 60, 40, 30, 20, 10], 2, false)).toBe(2);
    expect(promotionCount([40, 20, 5], 10, false)).toBe(1);
    expect(promotionCount([90, 0, 0], 3, false)).toBe(1);
    expect(promotionCount([90], 3, false)).toBe(1);
  });

  it("moves nobody up with no points, or from the top league", () => {
    expect(promotionCount([0, 0], 3, false)).toBe(0);
    expect(promotionCount([90, 60], 3, true)).toBe(0);
  });
});

describe("compareStandings", () => {
  const s = (over: Partial<Standing>): Standing => ({
    points: 100,
    days: 2,
    firstDay: "2027-01-02",
    firstSavedAt: 1000,
    key: "k",
    ...over,
  });
  it("ranks on points, then session days, then the first session day, then when it was saved", () => {
    expect(compareStandings(s({ points: 120 }), s({}))).toBeLessThan(0);
    expect(compareStandings(s({ days: 3 }), s({}))).toBeLessThan(0);
    expect(compareStandings(s({ firstDay: "2027-01-01" }), s({}))).toBeLessThan(0);
    expect(compareStandings(s({ firstSavedAt: 500 }), s({}))).toBeLessThan(0);
    expect(compareStandings(s({ key: "a" }), s({ key: "b" }))).toBeLessThan(0);
  });
  it("puts a student without a recitation after those with one", () => {
    expect(compareStandings(s({ points: 0, days: 0, firstDay: null, firstSavedAt: null }), s({ points: 0 }))).toBeGreaterThan(0);
  });
});

describe("settleTable", () => {
  it("moves up, places, the podium and who sees the result, from points sorted best first", () => {
    expect(settleTable([90, 60, 40, 0], 10, false)).toEqual([
      { result: "promoted", finalRank: 1, podium: true, showResult: true },
      { result: "stayed", finalRank: 2, podium: true, showResult: true },
      { result: "stayed", finalRank: 3, podium: false, showResult: true },
      { result: "stayed", finalRank: null, podium: false, showResult: false },
    ]);
  });
});
