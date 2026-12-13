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

/** A teacher may only work with their own circles; admins and supervisors pass (403 otherwise). */
export function assertCallerOwnsCircle(
  caller: SessionCaller,
  circle: { teacherId: string | null } | null | undefined,
): void {
  if (caller.role === UserRole.TEACHER && circle?.teacherId !== caller.id) {
    throw new ForbiddenException("You do not have access to this circle");
  }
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
