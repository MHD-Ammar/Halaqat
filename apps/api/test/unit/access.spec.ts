import { UserRole } from "@halaqat/types";
import { ForbiddenException } from "@nestjs/common";

import { writableFields } from "../../src/common/utils/writable-fields";
import { assertCallerOwnsCircle } from "../../src/sessions/session-access";

describe("writableFields", () => {
  it("drops the id, timestamps and tenant a client must not set", () => {
    const body = {
      id: "x",
      mosqueId: "other-mosque",
      mosque: {},
      createdAt: "t",
      updatedAt: "t",
      deletedAt: "t",
      name: "Ali",
    };
    expect(writableFields(body)).toEqual({ name: "Ali" });
  });

  it("drops extra server-controlled keys when asked", () => {
    expect(writableFields({ circleId: "c", title: "q" }, ["circleId"])).toEqual({ title: "q" });
  });

  it("handles an empty body", () => {
    expect(writableFields(undefined as unknown as object)).toEqual({});
  });
});

describe("assertCallerOwnsCircle", () => {
  const teacher = { id: "t1", role: UserRole.TEACHER };

  it("lets a teacher into their own circle", () => {
    expect(() => assertCallerOwnsCircle(teacher, { teacherId: "t1" })).not.toThrow();
  });

  it("refuses a teacher another teacher's circle, or a missing one", () => {
    expect(() => assertCallerOwnsCircle(teacher, { teacherId: "t2" })).toThrow(ForbiddenException);
    expect(() => assertCallerOwnsCircle(teacher, null)).toThrow(ForbiddenException);
  });

  it("lets an admin into any circle", () => {
    expect(() => assertCallerOwnsCircle({ id: "a", role: UserRole.ADMIN }, { teacherId: "t2" })).not.toThrow();
  });
});
