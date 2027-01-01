import { answeredAbout, changedSinceSent, followRow, retryFailure, retryOutcome, rowNow, saveFailure, tooOldToResend } from "../../../web/src/lib/form-save";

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

  it("tells a resend's unsettled first send apart", () => {
    expect(saveFailure(answered(409, { ...apiBody(409), message: "This save ended without an answer; check whether it was made" }), false)).toBe("unsettled");
    expect(saveFailure(answered(409, { ...apiBody(409), message: "This save is still on its way" }), false)).toBe("unknown");
    // (on an Arabic screen the client puts the Arabic message first and keeps the English one beside it)
    expect(saveFailure(answered(409, { ...apiBody(409), message: "هذا الحفظ ما زال في طريقه", messageEn: "This save is still on its way" }), false)).toBe("unknown");
  });

  it("knows a resend was answered about itself only past the API's door", () => {
    expect(answeredAbout(answered(400, apiBody(400)))).toBe(true);
    expect(answeredAbout(answered(503, apiBody(503)))).toBe(false);
    expect(answeredAbout(answered(429, apiBody(429)))).toBe(false);
    expect(answeredAbout(answered(401, apiBody(401)))).toBe(false);
    expect(answeredAbout(answered(502, "<html>"))).toBe(false);
    expect(answeredAbout({ isAxiosError: true, code: "ERR_NETWORK" })).toBe(false);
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

describe("changedSinceSent", () => {
  const opened = { title: "A", level: 5 };

  it("sees another admin's change to a field the edit sends, and nothing else", () => {
    // (untouched, or holding what was sent: the edit may go again as it was)
    expect(changedSinceSent({ title: "B" }, opened, { title: "A", level: 5 })).toBe(false);
    expect(changedSinceSent({ title: "B" }, opened, { title: "B", level: 5 })).toBe(false);
    // (another field changed elsewhere isn't this edit's to judge)
    expect(changedSinceSent({ title: "B" }, opened, { title: "A", level: 6 })).toBe(false);
    expect(changedSinceSent({ title: "B" }, opened, { title: "C", level: 5 })).toBe(true);
  });
});

describe("tooOldToResend", () => {
  it("stops sending a waiting save again well before the server forgets its key", () => {
    const sentAt = Date.UTC(2027, 0, 1);
    expect(tooOldToResend({ sentAt }, sentAt + 22 * 60 * 60 * 1000)).toBe(false);
    expect(tooOldToResend({ sentAt }, sentAt + 23 * 60 * 60 * 1000 + 1)).toBe(true);
  });
});

describe("followRow", () => {
  const formWith = (values: Record<string, unknown>) => {
    const set: Record<string, unknown> = {};
    const form = { getValues: () => values, setValue: (field: string, value: unknown) => (set[field] = value) } as unknown as Parameters<typeof followRow>[0];
    return { form, set };
  };

  it("moves only the fields left as sent to the row as it is now", () => {
    const { form, set } = formWith({ title: "B", icon: "⭐", stock: 10 });
    followRow(form, { title: "B", icon: "🎁", stock: 10 }, { title: "B", icon: "🎁", stock: 7 });
    expect(set).toEqual({ title: "B", stock: 7 });
  });

  it("moves a kind and its value together, only when both were left as sent", () => {
    const { form, set } = formWith({ type: "BONUS_XP", value: "200" });
    followRow(form, { type: "BONUS_XP", value: "100" }, { type: "TITLE", value: "Hero" }, { groups: [["type", "value"]] });
    expect(set).toEqual({});
  });

  it("reads the form as a save sends it", () => {
    const { form, set } = formWith({ value: "٢٠٠" });
    followRow(form, { value: "200" }, { value: "300" }, { asSent: (values) => ({ ...values, value: "200" }) });
    expect(set).toEqual({ value: "300" });
  });
});

describe("retryOutcome", () => {
  it("is another failure for an error no retry key judged", () => {
    expect(retryOutcome(new Error("x"))).toBe("notSaved");
    expect(retryOutcome(undefined)).toBe("notSaved");
  });
});

describe("retryFailure", () => {
  const offline = { isAxiosError: true, code: "ERR_NETWORK" };

  it("keeps the key while nothing says how the first send ended", () => {
    expect(retryFailure(offline, false, false)).toBe("unknown");
    // (a re-press sent offline, or stopped at the proxy, says nothing of the first send)
    expect(retryFailure(offline, true, true)).toBe("unknown");
    expect(retryFailure(answered(503, apiBody(503)), false, true)).toBe("unknown");
    expect(retryFailure(answered(429, apiBody(429)), false, true)).toBe("unknown");
  });

  it("lets it go once the API answered about the save, or says to check first", () => {
    expect(retryFailure(offline, true, false)).toBe("notSaved");
    expect(retryFailure(answered(400, apiBody(400)), false, true)).toBe("notSaved");
    expect(retryFailure(answered(403, apiBody(403)), false, true)).toBe("unsettled");
    expect(retryFailure({ ...answered(500, apiBody(500)), response: { status: 500, data: apiBody(500), headers: { "idempotency-ended": "true" } } }, false, false)).toBe("unsettled");
  });
});
