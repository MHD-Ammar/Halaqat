import { normalizeEmail } from "../../src/common/utils/email";

describe("normalizeEmail", () => {
  it("trims and lowercases, so one address is one account", () => {
    expect(normalizeEmail("  Admin.E@Halaqat.TEST ")).toBe("admin.e@halaqat.test");
    expect(normalizeEmail("a@b.c")).toBe("a@b.c");
  });
});
