import { validate } from "class-validator";

import { IsTextWhenGiven, TextAtLeast, TextUpTo } from "../../src/common/utils/dto-checks";

class Box {
  @TextUpTo(3, { message: "long" })
  @IsTextWhenGiven({ message: "kind" })
  value?: unknown;
}

const messages = async (value: unknown) => {
  const box = Object.assign(new Box(), { value });
  return (await validate(box)).flatMap((error) => Object.values(error.constraints ?? {}));
};

describe("TextUpTo and IsTextWhenGiven", () => {
  it("refuse longer text and a value of another kind, and let a missing value pass", async () => {
    expect(await messages("abc")).toEqual([]);
    expect(await messages("abcd")).toEqual(["long"]);
    // the spaces around the text don't count: it is saved trimmed
    expect(await messages(" abc ")).toEqual([]);
    expect(await messages(undefined)).toEqual([]);
    expect(await messages(null)).toEqual([]);
    expect(await messages(5)).toEqual(["kind"]);
    // an emoji counts as one character
    expect(await messages("🌙🌙🌙")).toEqual([]);
  });
});

class Name {
  @TextAtLeast(2, { message: "short" })
  value?: unknown;
}

describe("TextAtLeast", () => {
  const check = async (value: unknown) => (await validate(Object.assign(new Name(), { value }))).length === 0;

  it("counts characters as the forms do, without the spaces around the text", async () => {
    expect(await check("ab")).toBe(true);
    expect(await check(" a ")).toBe(false);
    // a check mark with its emoji selector is two characters, as the form counts it
    expect(await check("\u2714\uFE0F")).toBe(true);
    expect(await check(5)).toBe(true);
  });
});
