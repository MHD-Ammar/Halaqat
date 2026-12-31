import { numberAsText, trimmedText } from "../../src/common/utils/dto-transforms";

describe("dto transforms", () => {
  it("turns a number into the text the column holds, and leaves anything else", () => {
    expect(numberAsText({ value: 300 })).toBe("300");
    expect(numberAsText({ value: "300" })).toBe("300");
    expect(numberAsText({ value: null })).toBeNull();
    expect(numberAsText({ value: true })).toBe(true);
  });

  it("trims text, and leaves anything else", () => {
    expect(trimmedText({ value: "  a " })).toBe("a");
    expect(trimmedText({ value: undefined })).toBeUndefined();
    expect(trimmedText({ value: 5 })).toBe(5);
  });
});
