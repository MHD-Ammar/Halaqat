import { UserRole } from "@halaqat/types";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { EntityManager, FindOperator } from "typeorm";

import { MAX_QUERY_LIMIT, queryInt } from "../../src/common/utils/query-int";
import { writableFields } from "../../src/common/utils/writable-fields";
import { studentFilter } from "../../src/exams/exams.service";
import {
  assertCallerOwnsCircle,
  assertCanReadRecitation,
  assertCanReadSession,
  assertCanReadStudent,
  teacherScope,
  teacherStudentIdsSql,
} from "../../src/sessions/session-access";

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

/** A manager whose findOne returns `row`. */
function fakeManager(row: unknown) {
  const findOne = jest.fn().mockResolvedValue(row);
  return { manager: { findOne } as unknown as EntityManager, findOne };
}

describe("assertCanReadStudent", () => {
  const teacher = { id: "t1", role: UserRole.TEACHER };

  it("is a 404 when the student isn't in the mosque, and looks at removed rows too", async () => {
    const { manager, findOne } = fakeManager(null);
    await expect(assertCanReadStudent(manager, "s1", "m1", teacher)).rejects.toThrow(NotFoundException);
    expect(findOne.mock.calls[0][1]).toMatchObject({ where: { id: "s1", mosqueId: "m1" }, withDeleted: true });
  });

  it("gives a teacher their own circle's student", async () => {
    const row = { id: "s1", circle: { teacherId: "t1" } };
    await expect(assertCanReadStudent(fakeManager(row).manager, "s1", "m1", teacher)).resolves.toBe(row);
  });

  it("refuses a teacher another teacher's student, or one with no circle", async () => {
    await expect(
      assertCanReadStudent(fakeManager({ circle: { teacherId: "t2" } }).manager, "s1", "m1", teacher),
    ).rejects.toThrow(ForbiddenException);
    await expect(assertCanReadStudent(fakeManager({ circle: null }).manager, "s1", "m1", teacher)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it("refuses the teacher of a removed circle", async () => {
    const row = { circle: { teacherId: "t1", deletedAt: new Date() } };
    await expect(assertCanReadStudent(fakeManager(row).manager, "s1", "m1", teacher)).rejects.toThrow(
      ForbiddenException,
    );
  });

  it("leaves out a removed student for a write", async () => {
    const { manager, findOne } = fakeManager({ circle: { teacherId: "t1" } });
    await assertCanReadStudent(manager, "s1", "m1", teacher, { forWrite: true });
    expect(findOne.mock.calls[0][1]).toMatchObject({ withDeleted: false });
  });

  it("lets admins and supervisors read any student of the mosque", async () => {
    for (const role of [UserRole.ADMIN, UserRole.SUPERVISOR]) {
      const { manager } = fakeManager({ circle: { teacherId: "t2" } });
      await expect(assertCanReadStudent(manager, "s1", "m1", { id: "a", role })).resolves.toBeTruthy();
    }
  });
});

describe("assertCanReadSession", () => {
  const teacher = { id: "t1", role: UserRole.TEACHER };

  it("is a 404 when the session isn't in the mosque, and looks at removed rows too", async () => {
    const { manager, findOne } = fakeManager(null);
    await expect(assertCanReadSession(manager, "x", "m1", teacher)).rejects.toThrow(NotFoundException);
    expect(findOne.mock.calls[0][1]).toMatchObject({ withDeleted: true });
  });

  it("lets the circle's teacher, admins and supervisors in, and refuses other teachers", async () => {
    const row = { circle: { teacherId: "t1" } };
    await expect(assertCanReadSession(fakeManager(row).manager, "x", "m1", teacher)).resolves.toBeUndefined();
    await expect(
      assertCanReadSession(fakeManager(row).manager, "x", "m1", { id: "t2", role: UserRole.TEACHER }),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      assertCanReadSession(fakeManager(row).manager, "x", "m1", { id: "s", role: UserRole.SUPERVISOR }),
    ).resolves.toBeUndefined();
  });
});

describe("queryInt", () => {
  it("uses the default for a missing or bad value", () => {
    expect(queryInt(undefined, 50)).toBe(50);
    expect(queryInt("abc", 50)).toBe(50);
    expect(queryInt("0", 1)).toBe(1);
    expect(queryInt("-5", 50)).toBe(50);
    expect(queryInt("10abc", 50)).toBe(50);
    expect(queryInt("1e3", 50)).toBe(50);
  });

  it("keeps a good value and caps a huge limit", () => {
    expect(queryInt("20", 50, MAX_QUERY_LIMIT)).toBe(20);
    expect(queryInt("1000000", 50, MAX_QUERY_LIMIT)).toBe(MAX_QUERY_LIMIT);
    expect(queryInt("7", 1)).toBe(7);
    expect(queryInt("99999999999999999999", 50, MAX_QUERY_LIMIT)).toBe(MAX_QUERY_LIMIT);
  });
});

describe("teacherScope", () => {
  it("limits a teacher to their own id and leaves other staff unlimited", () => {
    expect(teacherScope({ id: "t1", role: UserRole.TEACHER })).toBe("t1");
    expect(teacherScope({ id: "a1", role: UserRole.ADMIN })).toBeUndefined();
    expect(teacherScope({ id: "e1", role: UserRole.EXAMINER })).toBeUndefined();
  });
});

describe("assertCanReadRecitation", () => {
  const teacher = { id: "t1", role: UserRole.TEACHER };
  const rec = { sessionId: "x", studentId: "s1" };

  it("lets other staff through without a query", async () => {
    const { manager, findOne } = fakeManager(null);
    await assertCanReadRecitation(manager, rec, "m1", { id: "a", role: UserRole.ADMIN });
    expect(findOne).not.toHaveBeenCalled();
  });

  it("lets a teacher read what was recorded in their circle's session", async () => {
    const { manager, findOne } = fakeManager({ circle: { teacherId: "t1" } });
    await expect(assertCanReadRecitation(manager, rec, "m1", teacher)).resolves.toBeUndefined();
    expect(findOne).toHaveBeenCalledTimes(1);
  });

  it("falls back to the student's circle, and refuses another teacher's", async () => {
    const findOne = jest
      .fn()
      .mockResolvedValueOnce({ circle: { teacherId: "t2" } })
      .mockResolvedValueOnce({ circle: { teacherId: "t2" } });
    const manager = { findOne } as unknown as EntityManager;
    await expect(assertCanReadRecitation(manager, rec, "m1", teacher)).rejects.toThrow(ForbiddenException);
    expect(findOne).toHaveBeenCalledTimes(2);
  });
});

describe("teacherStudentIdsSql", () => {
  it("lists students of the teacher's live circles only", () => {
    const sql = teacherStudentIdsSql(":teacherId");
    expect(sql).toContain("c.teacher_id = :teacherId");
    expect(sql).toContain("c.deleted_at IS NULL");
  });
});

describe("studentFilter (exam list)", () => {
  it("passes the student id through for staff who see everyone", () => {
    expect(studentFilter("s1", undefined)).toBe("s1");
    expect(studentFilter(undefined, undefined)).toBeUndefined();
  });

  it("keeps a teacher to their own students", () => {
    const op = studentFilter(undefined, "t1") as FindOperator<string>;
    expect(op.getSql?.("e.student_id")).toBe(`e.student_id IN (${teacherStudentIdsSql(":teacherId")})`);
    expect(op.objectLiteralParameters).toEqual({ teacherId: "t1", studentId: undefined });
  });

  it("adds the student filter on top of the teacher's own students", () => {
    const op = studentFilter("s1", "t1") as FindOperator<string>;
    expect(op.getSql?.("e.student_id")).toBe(
      `e.student_id IN (${teacherStudentIdsSql(":teacherId")}) AND e.student_id = :studentId`,
    );
    expect(op.objectLiteralParameters).toEqual({ teacherId: "t1", studentId: "s1" });
  });
});
