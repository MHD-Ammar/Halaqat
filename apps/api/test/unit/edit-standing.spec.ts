import { changedFields, editStanding, sameFieldValue } from "@halaqat/types";

interface Gift {
  title: string;
  kind: string;
  value: string;
}

const opened: Gift = { title: "Gift", kind: "BONUS_XP", value: "50" };
const pair = [["kind", "value"]] as const;

describe("editStanding", () => {
  it("is ready with the fields this admin changed when nobody else changed the row", () => {
    expect(editStanding({ ...opened, title: "New " }, opened, opened)).toEqual({ state: "ready", changed: ["title"] });
    expect(editStanding({ ...opened, title: " Gift " }, opened, opened)).toEqual({ state: "ready", changed: [] });
  });

  it("says a row deleted meanwhile is gone", () => {
    expect(editStanding(opened, opened, undefined)).toEqual({ state: "deleted" });
  });

  it("keeps this admin's changes over the row as it is now", () => {
    const latest = { ...opened, title: "Renamed elsewhere" };
    expect(editStanding({ ...opened, value: "80" }, opened, latest)).toEqual({
      state: "changedElsewhere",
      changed: ["value"],
      conflicts: [],
      merged: { ...latest, value: "80" },
    });
    expect(editStanding(opened, opened, latest)).toEqual({ state: "changedElsewhere", changed: [], conflicts: [], merged: latest });
  });

  it("shows the other change where both changed the same field", () => {
    const latest = { ...opened, title: "Theirs" };
    expect(editStanding({ ...opened, title: "Mine" }, opened, latest)).toEqual({
      state: "changedElsewhere",
      changed: ["title"],
      conflicts: ["title"],
      merged: latest,
    });
  });

  it("is ready when both set a field to the same value", () => {
    const latest = { ...opened, title: "Same" };
    expect(editStanding({ ...opened, title: "Same" }, opened, latest)).toEqual({ state: "ready", changed: [] });
    expect(editStanding({ ...opened, title: "Same", value: "70" }, opened, latest)).toEqual({ state: "ready", changed: ["value"] });
  });

  it("keeps a reward's kind and value together", () => {
    // another admin made it a title; this admin changed only the number: a clash on both
    const latest = { ...opened, kind: "TITLE", value: "Hafiz" };
    const standing = editStanding({ ...opened, value: "500" }, opened, latest, pair);
    expect(standing).toEqual({ state: "changedElsewhere", changed: ["kind", "value"], conflicts: ["kind", "value"], merged: latest });
    // a new kind with the same text still sends both
    expect(editStanding({ ...opened, kind: "TITLE" }, opened, opened, pair)).toEqual({ state: "ready", changed: ["kind", "value"] });
  });
});

describe("changedFields and sameFieldValue", () => {
  it("list the fields a form holds differently, spaces and empty values aside", () => {
    expect(changedFields({ ...opened, title: " Gift ", value: "60" }, opened)).toEqual(["value"]);
    expect(sameFieldValue(null, "")).toBe(true);
    expect(sameFieldValue(4, "4")).toBe(true);
    expect(sameFieldValue(4, 5)).toBe(false);
  });
});
