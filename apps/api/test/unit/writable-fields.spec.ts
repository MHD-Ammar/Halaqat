import { writableFields } from "../../src/common/utils/writable-fields";

describe("writableFields", () => {
  it("drops the protected fields and those left undefined, and keeps null", () => {
    expect(writableFields({ id: "x", mosqueId: "m", title: "t", rewardType: undefined, stock: null })).toEqual({ title: "t", stock: null });
  });

  it("drops the caller's extra fields", () => {
    expect(writableFields({ circleId: "c", title: "t" }, ["circleId"])).toEqual({ title: "t" });
  });
});
