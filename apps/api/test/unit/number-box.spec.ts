import { numberIssue, wholeNumber } from "../../../web/src/lib/number-box";

/** The first message a whole-number box shows for a value */
const firstMessage = (min: 0 | 1, value: unknown) => {
  const result = wholeNumber(min).safeParse(value);
  return result.success ? null : result.error.issues[0]?.message;
};

describe("a whole-number box", () => {
  it("takes a whole number in range", () => {
    expect(firstMessage(0, 0)).toBeNull();
    expect(firstMessage(1, 25)).toBeNull();
  });

  it("says a cleared box is required and other text isn't a number", () => {
    expect(firstMessage(0, undefined)).toBe("required");
    expect(firstMessage(0, Number.NaN)).toBe("wholeNumber");
    expect(firstMessage(0, 1.5)).toBe("wholeNumber");
  });

  it("says the limit before the whole-number check", () => {
    expect(firstMessage(0, 1e20)).toBe("numberTooBig");
    expect(firstMessage(0, Infinity)).toBe("numberTooBig");
    expect(firstMessage(0, -1e20)).toBe("minZero");
    expect(firstMessage(1, -Infinity)).toBe("minOne");
    expect(firstMessage(1, 0)).toBe("minOne");
  });

  it("gives the lowest value's message for a very negative number when asked", () => {
    expect(numberIssue({ input: -Infinity }, "minOne")).toBe("minOne");
    expect(numberIssue({ input: "x" })).toBe("wholeNumber");
    expect(numberIssue({ input: Infinity }, "minOne", "levelMax")).toBe("levelMax");
  });
});
