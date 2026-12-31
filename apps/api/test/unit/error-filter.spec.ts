import { failedCheckMessages, MILESTONE_FORM_MESSAGES } from "@halaqat/types";
import { BadRequestException, ForbiddenException, HttpException, HttpStatus, NotFoundException } from "@nestjs/common";
import { QueryFailedError } from "typeorm";

import { arabicMessage, asSentence, ERROR_CODES, errorCodeForStatus } from "@/common/errors";
import { GlobalExceptionFilter } from "@/common/filters";

function run(exception: unknown) {
  const json = jest.fn();
  const status = jest.fn(() => ({ json }));
  const host = {
    switchToHttp: () => ({
      getResponse: () => ({ status }),
      getRequest: () => ({ method: "GET", url: "/api/x", requestId: "req-12345678" }),
    }),
  };
  const filter = new GlobalExceptionFilter();
  // keep test output quiet
  (filter as unknown as { logger: { warn: jest.Mock; error: jest.Mock } }).logger = { warn: jest.fn(), error: jest.fn() };
  filter.catch(exception, host as never);
  return { code: (status.mock.calls[0] as unknown[])[0], body: json.mock.calls[0][0] };
}

describe("arabicMessage", () => {
  it("translates a known service message", () => {
    expect(arabicMessage("Student not found", ERROR_CODES.NOT_FOUND)).toBe("الطالب غير موجود.");
  });
  it("falls back to the message for the code", () => {
    expect(arabicMessage("Something new", ERROR_CODES.FORBIDDEN)).toBe("ليس لديك صلاحية لهذا الإجراء.");
  });
  it("maps statuses to codes", () => {
    expect(errorCodeForStatus(404)).toBe(ERROR_CODES.NOT_FOUND);
    expect(errorCodeForStatus(418)).toBe(ERROR_CODES.BAD_REQUEST);
    expect(errorCodeForStatus(503)).toBe(ERROR_CODES.INTERNAL_ERROR);
  });
});

describe("GlobalExceptionFilter", () => {
  it("keeps the English message and adds Arabic, code and request id", () => {
    const { code, body } = run(new NotFoundException("Student not found"));
    expect(code).toBe(404);
    expect(body).toMatchObject({
      statusCode: 404,
      code: "NOT_FOUND",
      message: "Student not found",
      messageAr: "الطالب غير موجود.",
      requestId: "req-12345678",
      path: "/api/x",
    });
  });

  it("turns validation errors into VALIDATION_FAILED with details", () => {
    const { body } = run(new BadRequestException(["name should not be empty", "age must be a number"]));
    expect(body.code).toBe("VALIDATION_FAILED");
    expect(body.details).toEqual(["name should not be empty", "age must be a number"]);
    expect(body.messageAr).toBe("بعض البيانات المُدخلة غير صحيحة.");
  });

  it("ignores a code that isn't one of ours", () => {
    const { body } = run(new ForbiddenException({ message: "nope", code: "MADE_UP" }));
    expect(body.code).toBe("FORBIDDEN");
  });

  it("maps database errors without leaking their text", () => {
    const dup = new QueryFailedError("insert", [], Object.assign(new Error("duplicate key secret_table"), { code: "23505" }));
    expect(run(dup).body).toMatchObject({ statusCode: HttpStatus.CONFLICT, code: "ALREADY_EXISTS" });

    const other = new QueryFailedError("select", [], Object.assign(new Error("relation secret_table missing"), { code: "42P01" }));
    const { code, body } = run(other);
    expect(code).toBe(500);
    expect(body.message).toBe("An unexpected error occurred");
    expect(JSON.stringify(body)).not.toContain("secret_table");
  });

  it("hides the text of an unknown error", () => {
    const { body } = run(new Error("/srv/app/secret.ts exploded"));
    expect(body.code).toBe("INTERNAL_ERROR");
    expect(JSON.stringify(body)).not.toContain("secret");
  });
});

describe("GlobalExceptionFilter database and status details", () => {
  it("answers a deadlock with 409 so the client can try again", () => {
    const deadlock = new QueryFailedError("update", [], Object.assign(new Error("deadlock detected"), { code: "40P01" }));
    expect(run(deadlock).body).toMatchObject({ statusCode: 409, code: "CONFLICT" });
  });

  it("answers bad data the database refused with 400", () => {
    const tooLong = new QueryFailedError("insert", [], Object.assign(new Error("value too long"), { code: "22001" }));
    expect(run(tooLong).body).toMatchObject({ statusCode: 400, code: "VALIDATION_FAILED" });
  });

  it("answers a required field sent as null with 400, in an edit or a new record", () => {
    for (const query of ['UPDATE "circle" SET "name" = $1', 'INSERT INTO "point_rule"']) {
      const notNull = new QueryFailedError(query, [], Object.assign(new Error("null value in column"), { code: "23502" }));
      expect(run(notNull).body).toMatchObject({ statusCode: 400, code: "VALIDATION_FAILED" });
    }
  });

  it("answers a number out of range in what was saved with 400, but in a report with 500", () => {
    const saved = new QueryFailedError('INSERT INTO "student"', [], Object.assign(new Error("out of range"), { code: "22003" }));
    expect(run(saved).body).toMatchObject({ statusCode: 400, code: "VALIDATION_FAILED" });
    const report = new QueryFailedError("SELECT sum(xp)::int", [], Object.assign(new Error("out of range"), { code: "22003" }));
    expect(run(report).body).toMatchObject({ statusCode: 500, code: "INTERNAL_ERROR" });
  });

  it("keeps a division by zero in our own SQL a 500", () => {
    const zero = new QueryFailedError("SELECT a / b", [], Object.assign(new Error("division by zero"), { code: "22012" }));
    expect(run(zero).body).toMatchObject({ statusCode: 500, code: "INTERNAL_ERROR" });
  });

  it("answers a malformed date with 400", () => {
    const badDate = new QueryFailedError("select", [], Object.assign(new Error('invalid input syntax for type date: "0501234567"'), { code: "22007" }));
    expect(run(badDate).body).toMatchObject({ statusCode: 400, code: "VALIDATION_FAILED" });
  });

  function logOf(exception: unknown, url = "/api/x"): string {
    const error = jest.fn();
    const warn = jest.fn();
    const filter = new GlobalExceptionFilter();
    (filter as unknown as { logger: object }).logger = { warn, error };
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: () => ({ json: jest.fn() }) }),
        getRequest: () => ({ method: "GET", url, requestId: "req-12345678" }),
      }),
    };
    filter.catch(exception, host as never);
    return JSON.stringify([...error.mock.calls, ...warn.mock.calls]);
  }

  it("keeps the values a user sent out of the error log", () => {
    const failed = new QueryFailedError("insert", [], Object.assign(new Error('bad value "0501234567"'), { code: "23514", table: "student" }));
    const logged = logOf(failed, "/api/students?search=0501234567");
    expect(logged).not.toContain("0501234567");
    expect(logged).toContain("/api/students");
    expect(logged).toContain("table=student");
  });

  it("logs the message of an error in our own SQL, which holds no user value", () => {
    const missing = new QueryFailedError("select", [], Object.assign(new Error('column "foo" does not exist'), { code: "42703" }));
    expect(logOf(missing)).toContain('column \\"foo\\" does not exist');
  });

  it("keeps a failed check constraint from our own code a 500", () => {
    const check = new QueryFailedError("insert", [], Object.assign(new Error("violates check"), { code: "23514" }));
    expect(run(check).body).toMatchObject({ statusCode: 500, code: "INTERNAL_ERROR" });
  });

  it("uses the reason phrase for error, whatever threw it", () => {
    expect(run(new HttpException("x", 409)).body.error).toBe("Conflict");
    expect(run(new NotFoundException("x")).body.error).toBe("Not Found");
  });
});

describe("several failed request checks", () => {
  const level = MILESTONE_FORM_MESSAGES.level;
  const title = MILESTONE_FORM_MESSAGES.title;

  it("gives each check's Arabic line, joined, when each has one", () => {
    expect(arabicMessage(`${level}, ${title}`, ERROR_CODES.VALIDATION_FAILED, [level, title])).toBe(
      `${arabicMessage(level, ERROR_CODES.VALIDATION_FAILED)} ${arabicMessage(title, ERROR_CODES.VALIDATION_FAILED)}`,
    );
  });

  it("adds the kind's sentence once for the checks with no Arabic line", () => {
    const generic = arabicMessage("x is odd", ERROR_CODES.VALIDATION_FAILED);
    expect(arabicMessage(`${level}, x is odd, y is odd`, ERROR_CODES.VALIDATION_FAILED, [level, "x is odd", "y is odd"])).toBe(
      `${arabicMessage(level, ERROR_CODES.VALIDATION_FAILED)} ${asSentence(generic)}`,
    );
  });

  it("says a message once when one field's checks share it", () => {
    const { body } = run(new BadRequestException({ message: [level, level, level] }));
    expect(body.message).toBe(level);
    expect(body.messageAr).toBe(arabicMessage(level, ERROR_CODES.VALIDATION_FAILED));
    expect(failedCheckMessages(ERROR_CODES.VALIDATION_FAILED, [level, title, level])).toEqual([level, title]);
    expect(failedCheckMessages(ERROR_CODES.CONFLICT, [level])).toEqual([]);
  });
});
