import { UserRole } from "@halaqat/types";
import { BadRequestException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { EntityManager } from "typeorm";

import { Attendance } from "./entities/attendance.entity";
import { Session } from "./entities/session.entity";
import { Student } from "../students/entities/student.entity";

export interface SessionCaller {
  id: string;
  role: UserRole;
}

/** The teacher id to limit a query to: the caller's own id for a teacher, none for other staff. */
export function teacherScope(caller: SessionCaller): string | undefined {
  return caller.role === UserRole.TEACHER ? caller.id : undefined;
}

/** A teacher may only work with their own circles; admins and supervisors pass (403 otherwise). */
export function assertCallerOwnsCircle(
  caller: SessionCaller,
  circle: { teacherId: string | null } | null | undefined,
): void {
  if (caller.role === UserRole.TEACHER && circle?.teacherId !== caller.id) {
    throw new ForbiddenException("You do not have access to this circle");
  }
}

/** A soft-deleted circle counts as no circle, so its old teacher loses access. */
function liveCircle<C extends { deletedAt?: Date | null }>(circle: C | null | undefined): C | null {
  return circle && !circle.deletedAt ? circle : null;
}

/**
 * SQL for the ids of the students a teacher may see: students in a circle
 * they teach now (a removed circle counts for nobody). The same rule as
 * `assertCanReadStudent`, for list queries. `param` is the placeholder for
 * the teacher's id, such as ":teacherId".
 */
export function teacherStudentIdsSql(param: string): string {
  return `SELECT s.id FROM student s
    JOIN circle c ON c.id = s.circle_id AND c.deleted_at IS NULL
    WHERE c.teacher_id = ${param}`;
}

/**
 * Loads a student for reading or working on their records (recitations,
 * points, mushaf, exams): 404 unless the student is in the caller's mosque.
 * A teacher only gets students in a circle they teach now (403), the same
 * rule as the student profile page: when a student moves circle, their
 * records go with them to the new teacher. (A recitation recorded in the
 * old teacher's session stays readable to them through
 * `assertCanReadRecitation`.) Reads include a removed student so history
 * stays visible; pass `{ forWrite: true }` to leave them out.
 */
export async function assertCanReadStudent(
  manager: EntityManager,
  studentId: string,
  mosqueId: string,
  caller: SessionCaller,
  options: { forWrite?: boolean } = {},
): Promise<Student> {
  const student = await manager.findOne(Student, {
    where: { id: studentId, mosqueId },
    relations: ["circle"],
    withDeleted: !options.forWrite,
  });
  if (!student) throw new NotFoundException(`Student with ID ${studentId} not found`);
  assertCallerOwnsCircle(caller, liveCircle(student.circle));
  return student;
}

/**
 * Checks that the caller may read a recitation already found in their
 * mosque. A teacher may when it was recorded in a session of a circle
 * they teach now (as in that session's list), or when the student is in
 * their circle now; anyone else is a 403. Other staff pass.
 */
export async function assertCanReadRecitation(
  manager: EntityManager,
  recitation: { sessionId: string; studentId: string },
  mosqueId: string,
  caller: SessionCaller,
): Promise<void> {
  if (caller.role !== UserRole.TEACHER) return;
  const session = await manager.findOne(Session, {
    where: { id: recitation.sessionId, mosqueId },
    relations: ["circle"],
    withDeleted: true,
  });
  if (liveCircle(session?.circle)?.teacherId === caller.id) return;
  await assertCanReadStudent(manager, recitation.studentId, mosqueId, caller);
}

/**
 * Checks that the caller may read this session's recitations: 404 unless the
 * session is in the caller's mosque, a removed one included; a teacher only
 * reads sessions of the circles they teach now (403), the same rule as for
 * recording in a session (sessions don't store who ran them, so a circle's
 * past sessions go with it to its new teacher).
 */
export async function assertCanReadSession(
  manager: EntityManager,
  sessionId: string,
  mosqueId: string,
  caller: SessionCaller,
): Promise<void> {
  const session = await manager.findOne(Session, {
    where: { id: sessionId, mosqueId },
    relations: ["circle"],
    withDeleted: true,
  });
  if (!session) throw new NotFoundException(`Session with ID ${sessionId} not found`);
  assertCallerOwnsCircle(caller, liveCircle(session.circle));
}

/**
 * Checks that the caller may record progress or award points for this student
 * in this session, and returns the student.
 *
 * - session and student must be in the caller's mosque (404 otherwise)
 * - a teacher may only use sessions of their own circles (403)
 * - the student must belong to the session's circle, or already be on its
 *   attendance list (covers a student who moved circle after the session) (400)
 */
export async function loadStudentForSession<K extends keyof Student>(
  manager: EntityManager,
  studentId: string,
  sessionId: string,
  mosqueId: string,
  caller: SessionCaller,
  select: K[],
): Promise<Pick<Student, K | "id" | "mosqueId" | "circleId">> {
  const session = await manager.findOne(Session, {
    where: { id: sessionId, mosqueId },
    relations: ["circle"],
  });
  if (!session) throw new NotFoundException(`Session with ID ${sessionId} not found`);

  assertCallerOwnsCircle(caller, session.circle);

  const student = await manager.findOne(Student, {
    where: { id: studentId, mosqueId },
    select: Array.from(new Set<keyof Student>(["id", "mosqueId", "circleId", ...select])),
  });
  if (!student) throw new NotFoundException(`Student with ID ${studentId} not found`);

  if (student.circleId !== session.circleId) {
    const onAttendance = await manager.exists(Attendance, { where: { sessionId, studentId } });
    if (!onAttendance) {
      throw new BadRequestException("Student is not in this session's circle");
    }
  }

  return student;
}
