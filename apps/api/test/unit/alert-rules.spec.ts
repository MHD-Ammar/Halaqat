import { RecitationQuality } from "@halaqat/types";

import { AlertKind, studentAlerts, StudentFacts } from "../../src/analytics/alert-rules";

const today = "2027-01-10";
const calm: StudentFacts = {
  attended: [true, false, true],
  lastRecitation: "2027-01-09",
  joined: "2026-09-01",
  circleMeets: true,
  sittings: [],
};

describe("studentAlerts", () => {
  it("has nothing to say about a student who comes and recites", () => {
    expect(studentAlerts(calm, today)).toEqual([]);
  });

  it("warns after two absences in a row, and says how many", () => {
    expect(studentAlerts({ ...calm, attended: [false, false, false, true] }, today)).toEqual([
      { kind: AlertKind.ABSENT_TWICE, count: 3 },
    ]);
    expect(studentAlerts({ ...calm, attended: [false, true, false] }, today)).toEqual([]);
  });

  it("warns after ten days with no recitation, only while the circle meets", () => {
    const quiet = { ...calm, lastRecitation: "2026-12-30" };
    expect(studentAlerts(quiet, today)).toEqual([{ kind: AlertKind.NO_RECITATION, count: 11 }]);
    expect(studentAlerts({ ...quiet, circleMeets: false }, today)).toEqual([]);
    // Never recited: counted from the day they joined
    expect(studentAlerts({ ...calm, lastRecitation: null, joined: "2027-01-05" }, today)).toEqual([]);
    // Placed in a circle but not come yet: nothing to count from
    expect(studentAlerts({ ...calm, lastRecitation: null, joined: null }, today)).toEqual([]);
  });

  it("warns when the last three grades fall clearly below the three before", () => {
    const { EXCELLENT, VERY_GOOD, GOOD, ACCEPTABLE } = RecitationQuality;
    expect(studentAlerts({ ...calm, sittings: [[GOOD], [ACCEPTABLE], [GOOD], [EXCELLENT], [VERY_GOOD], [EXCELLENT]] }, today)).toEqual([
      { kind: AlertKind.QUALITY_DROP },
    ]);
    // A small dip is no alarm
    expect(studentAlerts({ ...calm, sittings: [[VERY_GOOD], [GOOD], [VERY_GOOD], [EXCELLENT], [VERY_GOOD], [VERY_GOOD]] }, today)).toEqual([]);
  });

  it("counts one long session as one grade, not six", () => {
    const { EXCELLENT, VERY_GOOD, GOOD, ACCEPTABLE } = RecitationQuality;
    const oneSitting = [EXCELLENT, VERY_GOOD, EXCELLENT, GOOD, ACCEPTABLE, GOOD];
    expect(studentAlerts({ ...calm, sittings: [oneSitting] }, today)).toEqual([]);
    // Six sittings: each sitting's pages are averaged first
    const falling = [[GOOD, ACCEPTABLE], [GOOD], [ACCEPTABLE], [EXCELLENT, VERY_GOOD], [EXCELLENT], [VERY_GOOD]];
    expect(studentAlerts({ ...calm, sittings: falling }, today)).toEqual([{ kind: AlertKind.QUALITY_DROP }]);
  });
});
