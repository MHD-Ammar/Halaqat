import { QueryFailedError } from "typeorm";

import { printError } from "../../src/common/utils/print-error";

describe("printError", () => {
  let lines: string[];
  beforeEach(() => {
    lines = [];
    jest.spyOn(console, "error").mockImplementation((line: unknown) => void lines.push(String(line)));
  });
  afterEach(() => jest.restoreAllMocks());

  it("prints the stack, never the error's other fields", () => {
    const error = Object.assign(new Error("insert failed"), { parameters: ["$2b$10$secret-hash", "0999123456"] });
    printError(error);
    expect(lines.join("\n")).toContain("insert failed");
    expect(lines.join("\n")).not.toContain("secret-hash");
    expect(lines.join("\n")).not.toContain("0999123456");
  });

  it("prints the errors inside an AggregateError and a cause, never their other fields", () => {
    const inner = Object.assign(new Error("ECONNREFUSED 127.0.0.1:5432"), { parameters: ["inner-secret"] });
    const cause = Object.assign(new Error("the cause"), { detail: "cause-secret" });
    printError(new AggregateError([inner], "", { cause }));
    expect(lines.join("\n")).toContain("ECONNREFUSED 127.0.0.1:5432");
    expect(lines.join("\n")).toContain("the cause");
    expect(lines.join("\n")).not.toMatch(/inner-secret|cause-secret/);
  });

  it("leaves out a database error's message, which can quote what was sent", () => {
    const error = new QueryFailedError("INSERT ...", ["0999123456"], Object.assign(new Error('invalid input syntax for type uuid: "0999123456"'), { code: "22P02", table: "user" }));
    printError(error);
    expect(lines.join("\n")).toContain("QueryFailedError");
    expect(lines.join("\n")).toContain("22P02");
    expect(lines.join("\n")).not.toContain("0999123456");
  });

  it("prints only the kind of a thrown object (and a code), and nothing for a missing cause", () => {
    printError(Object.assign(new Error("top"), { cause: { phone: "0999123456", code: "ECONNRESET" } }));
    printError(Object.assign(new Error("again"), { cause: null }));
    expect(lines).toHaveLength(4);
    expect(lines[0]).toContain("top");
    expect(lines[1]).toBe("Caused by:");
    expect(lines[2]).toBe("A thrown Object (ECONNRESET)");
    expect(lines[3]).toContain("again");
  });

  it("gives a cause that isn't an Error by its kind only", () => {
    printError(new Error("save failed", { cause: "0999123456" }));
    expect(lines.slice(1)).toEqual(["Caused by:", "A thrown string"]);
  });

  it("reads a thrown object's kind without asking the object, and survives one that throws", () => {
    printError({ constructor: { name: "0999123456" } });
    printError({ [Symbol.toStringTag]: "0999123456" });
    const { proxy, revoke } = Proxy.revocable({}, {});
    revoke();
    printError(proxy);
    printError({ code: "0999123456" });
    printError({ code: "48213" });
    printError(Object.assign(() => undefined, { toString: () => "0999123456" }));
    printError({ get code() {
      return "ECONNRESET";
    } });
    expect(lines).toEqual([
      "A thrown Object",
      "A thrown Object",
      "A thrown object",
      "A thrown Object",
      "A thrown Object",
      "A thrown function",
      "A thrown Object",
    ]);
  });

  it("survives an error whose fields throw when read", () => {
    const error = new AggregateError([], "outer");
    Object.defineProperty(error, "errors", { value: null });
    Object.defineProperty(error, "cause", {
      get() {
        throw new Error("no");
      },
    });
    expect(() => printError(error)).not.toThrow();
    expect(lines.join("\n")).toContain("outer");
  });

  it("numbers the errors inside an AggregateError by position, and puts the database detail on the headline", () => {
    printError(new AggregateError([undefined, new Error("b")], "outer"));
    expect(lines.slice(1, 5)).toEqual(["Inside it (1 of 2):", "A thrown undefined", "Inside it (2 of 2):", lines[4]]);
    expect(lines[4]).toContain("b");
    lines = [];
    printError(new QueryFailedError("INSERT", [], Object.assign(new Error("dup"), { code: "23505", table: "user" })));
    expect(lines[0]!.split("\n")[0]).toBe("QueryFailedError (db: 23505; table=user)");
  });

  it("says a script threw nothing", () => {
    printError(undefined);
    expect(lines).toEqual(["A thrown undefined"]);
  });

  it("prints anything else as text", () => {
    printError("plain");
    expect(lines).toEqual(["plain"]);
  });

  it("doesn't say a chain was cut when nothing follows", () => {
    printError(new Error("1", { cause: new Error("2", { cause: new Error("3", { cause: new Error("4", { cause: null }) }) }) }));
    expect(lines).not.toContain("(more not shown)");
  });

  it("says when the chain of causes is cut", () => {
    const deep = new Error("1", { cause: new Error("2", { cause: new Error("3", { cause: new Error("4", { cause: new Error("5") }) }) }) });
    printError(deep);
    expect(lines.at(-1)).toBe("(more not shown)");
  });

  it("keeps a huge error short", () => {
    const members = Array.from({ length: 30 }, () => new AggregateError(Array.from({ length: 30 }, () => new Error("x")), "inner"));
    printError(new AggregateError(members, "outer"));
    expect(lines.join("\n").split("\n").length).toBeLessThanOrEqual(200);
    expect(lines.join("\n")).toMatch(/\((at least )?\d+ more (inside it|lines|lines of this error) not shown\)/);
  });

  it("keeps the root cause when an error is cut short", () => {
    const members = Array.from({ length: 30 }, () => new AggregateError(Array.from({ length: 30 }, () => new Error("x")), "inner"));
    printError(new AggregateError(members, "outer", { cause: new Error("root cause") }));
    const printed = lines.join("\n").split("\n");
    expect(printed.length).toBeLessThanOrEqual(200);
    expect(printed.join("\n")).toContain("root cause");
    expect(printed.at(-1)).not.toMatch(/^(Inside it \(\d+ of \d+\):|Caused by:)$/);
  });

  it("keeps to 200 lines whatever the shape, and notes whatever it leaves out", () => {
    const withFrames = (message: string, count: number, cause?: unknown) => {
      const error = new Error(message, cause === undefined ? undefined : { cause });
      error.stack = [`Error: ${message}`, ...Array.from({ length: count }, (_, i) => `    at f${i} (/app/dist/a.js:${i + 1}:1)`)].join("\n");
      return error;
    };
    for (const outer of [5, 19, 25]) {
      for (const inner of [0, 5, 30]) {
        lines = [];
        const members = Array.from({ length: 10 }, (_, i) => withFrames(`m${i}`, inner, withFrames(`c${i}`, inner)));
        const top = new AggregateError(members, "outer", { cause: withFrames("root", inner, withFrames("deeper", inner)) });
        top.stack = withFrames("outer", outer).stack;
        printError(top);
        const printed = lines.join("\n").split("\n");
        expect(printed.length).toBeLessThanOrEqual(200);
        // Nothing left out silently: either all of it shows or a note says what didn't
        const frames = printed.filter((line) => line.startsWith("    at")).length;
        expect(printed.join("\n")).toContain("Error: root");
        // No label left with nothing under it
        printed.forEach((line, i) => {
          if (/^(Inside it \(\d+ of \d+\):|Caused by:)$/.test(line)) expect(printed[i + 1]).not.toMatch(/not shown\)$/);
        });
        // What shows and what the notes count add up to every frame
        const noted = printed.join("\n").match(/\((\d+) more lines? not shown\)/g) ?? [];
        const notedCount = noted.reduce((sum, note) => sum + Number(/\d+/.exec(note)![0]), 0);
        // (after the final cut, its note counts printed lines, so only a whole print adds up exactly)
        if (!/lines of this error not shown\)$/.test(printed.at(-1) ?? "")) expect(frames + notedCount).toBe(outer + 22 * inner);
      }
    }
  });

  it("prints a thrown text of exactly 200 lines whole", () => {
    printError(Array.from({ length: 200 }, (_, i) => `line ${i}`).join("\n"));
    expect(lines.join("\n").split("\n").at(-1)).toBe("line 199");
  });

  it("keeps the frames of an error with a long message, and numbers a gap among the errors inside", () => {
    const long = new Error("diff");
    long.stack = ["Error: diff", ...Array.from({ length: 30 }, (_, i) => `line ${i}`), "    at quoted (/x.js:1:1)", "end of quote", "    at a (/app/dist/a.js:1:1)", "    at b (/app/dist/b.js:2:2)"].join("\n");
    printError(long);
    expect(lines[0]!.split("\n")).toEqual([
      "Error: diff",
      ...Array.from({ length: 18 }, (_, i) => `line ${i}`),
      "(14 more lines not shown)",
      "    at a (/app/dist/a.js:1:1)",
      "    at b (/app/dist/b.js:2:2)",
    ]);
    lines = [];
    const outer = new AggregateError([], "outer");
    const gap: unknown[] = [];
    gap[1] = new Error("b");
    Object.defineProperty(outer, "errors", { value: gap });
    printError(outer);
    expect(lines).toContain("Inside it (1 of 2):");
    expect(lines).toContain("A thrown undefined");
  });

  it("drops a label that the cut would leave with nothing under it", () => {
    const withFrames = (message: string, count: number) => {
      const error = new Error(message);
      error.stack = [`Error: ${message}`, ...Array.from({ length: count }, (_, i) => `    at f${i} (/app/dist/a.js:${i + 1}:1)`)].join("\n");
      return error;
    };
    // 9 lines for the top, then 21 for each member: the tenth member's label lands on line 199
    const top = new AggregateError(Array.from({ length: 10 }, (_, i) => withFrames(`m${i}`, 19)), "outer");
    top.stack = withFrames("outer", 8).stack;
    printError(top);
    const printed = lines.join("\n").split("\n");
    expect(printed).not.toContain("Inside it (10 of 10):");
    expect(printed.at(-1)).toBe("(at least 21 more lines of this error not shown)");
  });

  it("keeps a stack's frames in order, a frame with no file included", () => {
    const error = new Error("retry failed");
    error.stack = ["Error: retry failed", "    at a (/app/dist/a.js:1:1)", "    at async Promise.all (index 0)", "    at b (/app/dist/b.js:2:2)"].join("\n");
    printError(error);
    expect(lines[0]!.split("\n")).toEqual(["Error: retry failed", "    at a (/app/dist/a.js:1:1)", "    at async Promise.all (index 0)", "    at b (/app/dist/b.js:2:2)"]);
  });

  it("counts a quoted stack before a full stack as message, and keeps both limits", () => {
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 25;
    try {
      const real = Array.from({ length: 25 }, (_, i) => `    at real${i} (/app/dist/r.js:${i + 1}:1)`);
      const quoted = Array.from({ length: 5 }, (_, i) => `    at quoted${i} (/x.js:${i + 1}:1)`);
      const error = new Error("retry failed");
      error.stack = ["Error: retry failed", ...Array.from({ length: 29 }, (_, i) => `line ${i}`), ...quoted, ...real, ""].join("\n");
      printError(error);
      expect(lines[0]!.split("\n")).toEqual(["Error: retry failed", ...Array.from({ length: 18 }, (_, i) => `line ${i}`), "(16 more lines not shown)", ...real.slice(0, 20)]);
      expect(lines[1]).toBe("(5 more lines not shown)");
    } finally {
      Error.stackTraceLimit = limit;
    }
  });

  it("cuts a message one line past the cap", () => {
    const error = new Error("m");
    error.stack = ["Error: m", ...Array.from({ length: 20 }, (_, i) => `line ${i}`), "    at a (/app/dist/a.js:1:1)"].join("\n");
    printError(error);
    expect(lines[0]!.split("\n")).toEqual(["Error: m", ...Array.from({ length: 18 }, (_, i) => `line ${i}`), "(2 more lines not shown)", "    at a (/app/dist/a.js:1:1)"]);
  });

  it("guesses the frames of a short stack and of one longer than the limit", () => {
    // A short stack: a quoted "at" line at the end of the message reads as a frame (the guess's known limit)
    const short = new Error("m");
    short.stack = ["Error: m", "quoted:", "    at quoted (/x.js:1:1)", "    at a (/app/dist/a.js:1:1)"].join("\n");
    printError(short);
    expect(lines[0]!.split("\n").slice(-2)).toEqual(["    at quoted (/x.js:1:1)", "    at a (/app/dist/a.js:1:1)"]);
    // Longer than the limit: the frames past it go with the message, and a note counts what's cut
    lines = [];
    const limit = Error.stackTraceLimit;
    Error.stackTraceLimit = 10;
    try {
      const long = new Error("m");
      long.stack = ["Error: m", ...Array.from({ length: 30 }, (_, i) => `    at f${i} (/app/dist/a.js:${i + 1}:1)`)].join("\n");
      printError(long);
      const printed = lines[0]!.split("\n");
      expect(printed).toHaveLength(1 + 18 + 1 + 10);
      expect(printed[19]).toBe("(2 more lines not shown)");
    } finally {
      Error.stackTraceLimit = limit;
    }
  });

  it("prints a message that fills the cap with its headline whole", () => {
    const error = new Error("m");
    error.stack = ["Error: m", ...Array.from({ length: 19 }, (_, i) => `line ${i}`), "    at a (/app/dist/a.js:1:1)"].join("\n");
    printError(error);
    expect(lines[0]!.split("\n")).toHaveLength(21);
    expect(lines.join("\n")).not.toMatch(/not shown/);
  });

  it("cuts a long thrown text", () => {
    printError(Array.from({ length: 500 }, (_, i) => `line ${i}`).join("\n"));
    expect(lines.join("\n").split("\n")).toHaveLength(200);
    expect(lines.at(-1)).toBe("(at least 301 more lines of this error not shown)");
  });
});
