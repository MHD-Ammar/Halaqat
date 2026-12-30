import { Logger } from "@nestjs/common";
import { CannotExecuteNotConnectedError, QueryFailedError } from "typeorm";

import { AchievementService } from "../../src/gamification/achievement.service";
import { AchievementCriteriaType } from "../../src/gamification/entities/achievement.entity";

/** A service whose badge reading is a stub that waits until settled */
function serviceWithStub() {
  const service = new (AchievementService as unknown as new (...deps: unknown[]) => AchievementService)({}, {}, {}, {}, {}, {});
  const calls: Array<{ studentId: string; kinds: AchievementCriteriaType[]; release: () => void; fail: (error: Error) => void }> = [];
  jest.spyOn(service, "evaluateAchievements").mockImplementation((studentId: string, _manager, _cache, kinds) => {
    return new Promise((resolve, reject) => calls.push({ studentId, kinds: kinds ?? [], release: () => resolve([]), fail: reject }));
  });
  return { service, calls };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe("badge checks after a record", () => {
  beforeEach(() => {
    jest.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    jest.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("runs three at a time and checks each student once, with every kind asked for", async () => {
    const { service, calls } = serviceWithStub();
    service.unlockAfterRecord(["a", "b", "c", "d", "e"], [AchievementCriteriaType.COMEBACKS]);
    service.unlockAfterRecord(["d", "e"], [AchievementCriteriaType.COMMITMENT_WEEKS]);
    await flush();
    expect(calls.map((call) => call.studentId)).toEqual(["a", "b", "c"]);
    calls.forEach((call) => call.release());
    await flush();
    expect(calls.map((call) => call.studentId)).toEqual(["a", "b", "c", "d", "e"]);
    expect(calls[3]!.kinds).toEqual([AchievementCriteriaType.COMEBACKS, AchievementCriteriaType.COMMITMENT_WEEKS]);
  });

  it("never checks one student twice at once: a new record waits for the running check", async () => {
    const { service, calls } = serviceWithStub();
    service.unlockAfterRecord(["a"], [AchievementCriteriaType.COMEBACKS]);
    await flush();
    service.unlockAfterRecord(["a"], [AchievementCriteriaType.JUZ_HELD]);
    await flush();
    expect(calls).toHaveLength(1);
    calls[0]!.release();
    await flush();
    expect(calls).toHaveLength(2);
    expect(calls[1]!.kinds).toEqual([AchievementCriteriaType.JUZ_HELD]);
  });

  it("keeps a slow check's place and says it is still running", async () => {
    jest.useFakeTimers();
    try {
      const { service, calls } = serviceWithStub();
      service.unlockAfterRecord(["a", "b", "c", "d"], [AchievementCriteriaType.COMEBACKS]);
      await Promise.resolve();
      expect(calls).toHaveLength(3);
      await jest.advanceTimersByTimeAsync(30_000);
      expect(calls).toHaveLength(3);
      expect(Logger.prototype.warn).toHaveBeenCalled();
      calls[0]!.release();
      await jest.advanceTimersByTimeAsync(0);
      expect(calls.map((call) => call.studentId)).toContain("d");
    } finally {
      jest.useRealTimers();
    }
  });

  it("stops taking checks when the app closes, and logs none whose database closed under it", async () => {
    const { service, calls } = serviceWithStub();
    service.unlockAfterRecord(["a", "b", "c", "d", "e", "f"], [AchievementCriteriaType.COMEBACKS]);
    await flush();
    const closed = service.beforeApplicationShutdown();
    const closing = [
      new Error("Connection with postgres database is not established"),
      new Error("Driver not Connected"),
      new Error("Client was closed and is not queryable"),
    ];
    calls.forEach((call, i) => call.fail(closing[i]!));
    await closed;
    // The other closing errors, read the same way
    const more = serviceWithStub();
    more.service.unlockAfterRecord(["x", "y", "z"], [AchievementCriteriaType.COMEBACKS]);
    await flush();
    void more.service.beforeApplicationShutdown();
    more.calls[0]!.fail(new Error("Connection terminated"));
    more.calls[1]!.fail(new CannotExecuteNotConnectedError("default"));
    // As the API gets it: wrapped by TypeORM, which drops the "Error: " in front
    more.calls[2]!.fail(new QueryFailedError("select 1", [], new Error("Connection terminated")));
    await flush();
    service.unlockAfterRecord(["g"], [AchievementCriteriaType.COMEBACKS]);
    await flush();
    expect(calls.map((call) => call.studentId)).toEqual(["a", "b", "c"]);
    expect(Logger.prototype.error).not.toHaveBeenCalled();
  });

  it("still logs a real failure while closing, and waits 5 s at most for a stuck check", async () => {
    jest.useFakeTimers();
    try {
      const { service, calls } = serviceWithStub();
      service.unlockAfterRecord(["a", "b"], [AchievementCriteriaType.COMEBACKS]);
      await Promise.resolve();
      let done = false;
      void service.beforeApplicationShutdown().then(() => (done = true));
      // A crashed database isn't the app closing it
      calls[0]!.fail(new Error("Connection terminated unexpectedly"));
      await jest.advanceTimersByTimeAsync(0);
      expect(Logger.prototype.error).toHaveBeenCalledTimes(1);
      expect(done).toBe(false);
      await jest.advanceTimersByTimeAsync(5_000);
      expect(done).toBe(true);
      // An error that says the pool is ending isn't logged
      calls[1]!.fail(new Error("Cannot use a pool after calling end on the pool"));
      await jest.advanceTimersByTimeAsync(0);
      expect(Logger.prototype.error).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });
});
