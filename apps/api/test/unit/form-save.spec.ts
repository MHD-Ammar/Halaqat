import { rowNow, saveFailure } from "../../../web/src/lib/form-save";

const apiBody = (statusCode: number) => ({ statusCode, code: "X", message: "x", messageAr: "x" });
const answered = (status: number, data?: unknown) => ({ isAxiosError: true, response: { status, data } });

describe("saveFailure", () => {
  it("believes the API's own answers", () => {
    expect(saveFailure(answered(404, apiBody(404)), false)).toBe("gone");
    expect(saveFailure(answered(400, apiBody(400)), false)).toBe("notSaved");
    // (the API's own refusal, such as its 503 when the proxy isn't set up, means nothing was saved)
    expect(saveFailure(answered(503, apiBody(503)), false)).toBe("notSaved");
    // (its own 500 can come after the write committed)
    expect(saveFailure(answered(500, apiBody(500)), false)).toBe("unknown");
  });

  it("can't tell from an answer that something in between gave", () => {
    for (const status of [500, 502, 503, 504, 524]) expect(saveFailure(answered(status, "<html>"), false)).toBe("unknown");
    expect(saveFailure(answered(504, { statusCode: 504, message: "Gateway timeout" }), false)).toBe("unknown");
    expect(saveFailure(answered(404, "<html>"), false)).toBe("unknown");
    expect(saveFailure(answered(400, "<html>"), false)).toBe("notSaved");
  });

  it("knows whether a request with no answer could have left", () => {
    expect(saveFailure({ isAxiosError: true, code: "ERR_NETWORK" }, false)).toBe("unknown");
    expect(saveFailure({ isAxiosError: true, code: "ERR_NETWORK" }, true)).toBe("notSaved");
    expect(saveFailure(new Error("x"), false)).toBe("notSaved");
  });
});

describe("rowNow", () => {
  const rows = [{ id: "a", name: "A" }];

  it("finds the row, says it's gone, or says the list couldn't be read", async () => {
    expect(await rowNow(async () => ({ data: rows, isError: false, error: null }), "a")).toEqual({ kind: "found", latest: rows[0] });
    expect(await rowNow(async () => ({ data: rows, isError: false, error: null }), "b")).toEqual({ kind: "gone" });
    const error = new Error("offline");
    expect(await rowNow(async () => ({ data: undefined, isError: true, error }), "a")).toEqual({ kind: "readFailed", error });
  });
});
