import { QueryFailedError } from "typeorm";

import { isUniqueViolation } from "../../src/common/utils/unique-violation";

/** A failed query with the given Postgres error fields. */
function failed(driverError: Record<string, string>): QueryFailedError {
  return new QueryFailedError("INSERT ...", [], Object.assign(new Error("db"), driverError));
}

describe("isUniqueViolation", () => {
  const emailClash = failed({ code: "23505", table: "user", detail: "Key (email)=(a@x.com) already exists." });

  it("matches a unique clash, on any table or on the one named", () => {
    expect(isUniqueViolation(emailClash)).toBe(true);
    expect(isUniqueViolation(emailClash, "user", "email")).toBe(true);
  });

  it("ignores other errors, tables and columns", () => {
    expect(isUniqueViolation(new Error("x"))).toBe(false);
    expect(isUniqueViolation(failed({ code: "23503", table: "user" }))).toBe(false);
    expect(isUniqueViolation(emailClash, "mosque")).toBe(false);
    expect(isUniqueViolation(emailClash, "user", "code")).toBe(false);
  });
});
