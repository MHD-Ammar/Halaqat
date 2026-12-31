import { BadRequestException, ConflictException, InternalServerErrorException } from "@nestjs/common";
import { QueryFailedError } from "typeorm";

import { isSaveKey, refusedBeforeMade, saveFingerprint } from "../../src/common/save-once/save-once-rules";

describe("save keys", () => {
  it("takes a random id and refuses anything else", () => {
    expect(isSaveKey("3f2b6c1e-8a4d-4b7e-9c1a-2d5e6f7a8b9c")).toBe(true);
    expect(isSaveKey("short")).toBe(false);
    expect(isSaveKey("has spaces in it, not a key")).toBe(false);
    expect(isSaveKey("a".repeat(65))).toBe(false);
  });

  it("gives the same save the same fingerprint, and another save another", () => {
    const one = saveFingerprint("post", "/api/x", { a: 1 }, "m1");
    expect(saveFingerprint("POST", "/api/x", { a: 1 }, "m1")).toBe(one);
    expect(saveFingerprint("POST", "/api/x", { a: 2 }, "m1")).not.toBe(one);
    expect(saveFingerprint("PUT", "/api/x", { a: 1 }, "m1")).not.toBe(one);
    expect(saveFingerprint("POST", "/api/y", { a: 1 }, "m1")).not.toBe(one);
    // (an account moved to another mosque, or left without one, makes another save)
    expect(saveFingerprint("POST", "/api/x", { a: 1 }, "m2")).not.toBe(one);
    expect(saveFingerprint("POST", "/api/x", { a: 1 }, null)).not.toBe(one);
    expect(saveFingerprint("DELETE", "/api/x", undefined, "m1")).toBe(saveFingerprint("DELETE", "/api/x", null, "m1"));
  });

  it("lets a key go again only after a refusal, which made nothing", () => {
    expect(refusedBeforeMade(new BadRequestException("x"))).toBe(true);
    expect(refusedBeforeMade(new ConflictException("x"))).toBe(true);
    expect(refusedBeforeMade(new InternalServerErrorException("x"))).toBe(false);
    expect(refusedBeforeMade(new Error("connection lost"))).toBe(false);
    // (the database undid the one write: a deadlock or a unique clash; a lost connection may come after it)
    expect(refusedBeforeMade(Object.assign(new QueryFailedError("insert", [], new Error("deadlock")), { driverError: { code: "40P01" } }))).toBe(true);
    expect(refusedBeforeMade(Object.assign(new QueryFailedError("insert", [], new Error("lost")), { driverError: { code: "08006" } }))).toBe(false);
  });
});
