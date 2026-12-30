import { EntityNotFoundError, EntityPropertyNotFoundError, QueryFailedError } from "typeorm";

import { databaseDetail, errorSummary, safeDatabaseMessage, stackForLog, stackWithCauses } from "../../src/common/utils/error-log";

const driverError = (code: string, message: string) =>
  Object.assign(new Error(message), { code, table: "user", column: "phone", constraint: "UQ_phone" });

describe("stackForLog", () => {
  it("keeps an ordinary error's stack", () => {
    expect(stackForLog(new Error("plain trouble"))).toContain("plain trouble");
  });

  it("drops the message of a TypeORM error, which can quote the query's values", () => {
    const notFound = new EntityNotFoundError("User", { email: "someone@example.com" });
    expect(stackForLog(notFound)).not.toContain("someone@example.com");
    expect(stackForLog(notFound).split("\n")[0]).toBe("EntityNotFoundError");
    // Its criteria span several lines; the frames after them stay
    expect(stackForLog(notFound)).toMatch(/\n\s+at .*error-log\.spec/);
  });

  it("keeps the message of a TypeORM error known to hold no values", () => {
    expect(stackForLog(new EntityPropertyNotFoundError("nmae", { name: "User" } as never))).toContain("nmae");
  });

  it("drops a quoted value's line even when it looks like a stack frame", () => {
    const failed = new QueryFailedError("SELECT 1", [], driverError("22P02", 'bad uuid: "x\n    at leaked (0999123456)"'));
    expect(stackForLog(failed)).not.toContain("0999123456");
  });
});

describe("which stack frames stay", () => {
  it("keeps async, new and Windows-path frames, spaces included", () => {
    const error = new EntityNotFoundError("User", { email: "someone@example.com" });
    error.stack = [
      "EntityNotFoundError: Could not find any entity of type \"User\" matching: {",
      '    "email": "someone@example.com"',
      "}",
      "    at async UsersService.create (/app/dist/users/users.service.js:42:5)",
      "    at new QueryFailedError (/app/node_modules/typeorm/error/QueryFailedError.js:9:9)",
      "    at Object.save (C:\\Users\\Mhd Ammar\\Halaqat\\dist\\main.js:1:2)",
      "    at Object.save (C:\\Program Files (x86)\\app\\main.js:1:2)",
      "    at get bar (/app/dist/x.js:1:30)",
      "    at Repository.save [as store] (/app/dist/y.js:2:3)",
      "    at node:internal/process/task_queues:95:5",
      "    at file:///app/dist/main.mjs:3:4",
      "    at async /app/dist/mosques/mosques.service.js:40:12",
      "    at leak (0999123456)",
      "    at my phone (/is 0999123456:1:1)",
      "    at /var 0999123456:1:1",
      "    at fn (/a.js:1:2",
    ].join("\n");
    error.message = 'Could not find any entity of type "User" matching: {\n    "email": "someone@example.com"\n}';
    expect(stackForLog(error).split("\n")).toEqual([
      "EntityNotFoundError",
      "    at async UsersService.create (/app/dist/users/users.service.js:42:5)",
      "    at new QueryFailedError (/app/node_modules/typeorm/error/QueryFailedError.js:9:9)",
      "    at Object.save (C:\\Users\\Mhd Ammar\\Halaqat\\dist\\main.js:1:2)",
      "    at Object.save (C:\\Program Files (x86)\\app\\main.js:1:2)",
      "    at get bar (/app/dist/x.js:1:30)",
      "    at Repository.save [as store] (/app/dist/y.js:2:3)",
      "    at node:internal/process/task_queues:95:5",
      "    at file:///app/dist/main.mjs:3:4",
      "    at async /app/dist/mosques/mosques.service.js:40:12",
    ]);
  });
});

describe("safeDatabaseMessage and databaseDetail", () => {
  it("keep Postgres's message only where it can't hold a value", () => {
    expect(safeDatabaseMessage(driverError("22001", "value too long for type character varying(20)"))).toContain("too long");
    expect(safeDatabaseMessage(driverError("42703", 'column "x" does not exist'))).toContain("does not exist");
    expect(safeDatabaseMessage(driverError("23505", "duplicate key (phone)=(0999123456)"))).toBeUndefined();
  });

  it("say where a database error happened, without its values", () => {
    const failed = new QueryFailedError("INSERT", ["0999123456"], driverError("23505", "duplicate key (phone)=(0999123456)"));
    expect(databaseDetail(failed)).toBe(" (db: 23505; table=user; column=phone; constraint=UQ_phone)");
    expect(errorSummary(failed)).toBe("QueryFailedError (db: 23505; table=user; column=phone; constraint=UQ_phone)");
  });
});

describe("reading a broken error", () => {
  it("never throws, and says so in a fixed line", () => {
    const failed = new QueryFailedError("SELECT 1", [], new Error("x"));
    Object.defineProperty(failed, "driverError", {
      get() {
        throw new Error("boom");
      },
    });
    expect(databaseDetail(failed)).toBe("");
    const unreadable = new Error("y");
    Object.defineProperty(unreadable, "stack", {
      get() {
        throw new Error("boom");
      },
    });
    expect(stackForLog(unreadable)).toBe("An error whose fields can't be read");
  });

  it("keeps no frame when the message changed after the stack was read", () => {
    const changed = new QueryFailedError("SELECT 1", [], new Error('a\n    at leak (0999123456)\nb'));
    void changed.stack;
    changed.message = "one";
    expect(stackForLog(changed)).not.toContain("0999123456");
  });

  it("keeps no quoted line passed off as a frame when the message was trimmed to a prefix", () => {
    const trimmed = new QueryFailedError("SELECT 1", [], new Error("bad: x\n    at leak (0999123456)"));
    void trimmed.stack;
    trimmed.message = trimmed.message.split("\n")[0]!;
    expect(stackForLog(trimmed)).not.toContain("0999123456");
    expect(stackForLog(trimmed)).toMatch(/\n\s+at .*error-log\.spec/);
  });
});

describe("stackWithCauses", () => {
  it("leaves the database detail to the message, and gives a thrown value by its kind", () => {
    const failed = new QueryFailedError("INSERT", [], Object.assign(new Error("dup"), { code: "23505", table: "user" }));
    expect(stackWithCauses(failed).split("\n")[0]).toBe("QueryFailedError");
    expect(stackWithCauses("0999123456")).toBe("A thrown string");
    expect(errorSummary("0999123456")).toBe("A thrown string");
    expect(errorSummary(null)).toBe("A thrown null");
  });
});
