import { NotFoundException } from "@nestjs/common";
import { EntityManager } from "typeorm";

import { StudentMilestone } from "./entities/student-milestone.entity";
import { unlockEligibleMilestones } from "./milestone-unlocks";
import { calculateLevelFromXp } from "../common/constants/leveling-curve";
import { titleAfterLevelUp } from "../common/constants/student-titles";
import { Student } from "../students/entities/student.entity";

export interface AwardXpResult {
  /** The store balance after the award */
  totalXp: number;
  /** Everything earned after the award; the level comes from it */
  earnedXp: number;
  currentLevel: number;
  levelUp: boolean;
  unlockedMilestones: StudentMilestone[];
}

/**
 * Adds XP a student earned under a row lock: it raises both the store balance
 * and everything earned, recalculates the level from what was earned, and on
 * a level-up updates the level title and unlocks milestones. A negative award
 * (a correction) lowers both, but never the level.
 *
 * Must run inside a transaction (pass its manager), so a concurrent XP award
 * can't overwrite this one.
 */
export async function awardXp(
  manager: EntityManager,
  studentId: string,
  xp: number,
): Promise<AwardXpResult> {
  const student = await manager.findOne(Student, {
    where: { id: studentId },
    lock: { mode: "pessimistic_write" },
    select: ["id", "mosqueId", "totalXp", "earnedXp", "currentLevel", "activeTitle"],
    // A removed (soft-deleted) student's XP still follows corrections to
    // their past submissions and refunds.
    withDeleted: true,
  });
  if (!student) throw new NotFoundException("Student not found");

  const totalXp = student.totalXp + xp;
  const earnedXp = student.earnedXp + xp;
  // A level reached is kept, even after a correction lowers what was earned
  const currentLevel = Math.max(student.currentLevel, calculateLevelFromXp(earnedXp));
  const levelUp = currentLevel > student.currentLevel;

  let unlockedMilestones: StudentMilestone[] = [];
  const update: Partial<Student> = { totalXp, earnedXp, currentLevel };
  if (levelUp) {
    update.activeTitle = titleAfterLevelUp(student.activeTitle, currentLevel);
    unlockedMilestones = await unlockEligibleMilestones(manager, studentId, student.mosqueId, currentLevel);
  }
  await manager.update(Student, studentId, update);

  return { totalXp, earnedXp, currentLevel, levelUp, unlockedMilestones };
}

/**
 * Gives XP back to the store balance only, under a row lock: a refund of a
 * cancelled purchase. The XP was earned once already, so neither the XP
 * earned nor the level changes. Must run inside a transaction.
 */
export async function refundToBalance(manager: EntityManager, studentId: string, xp: number): Promise<void> {
  const student = await manager.findOne(Student, {
    where: { id: studentId },
    lock: { mode: "pessimistic_write" },
    select: ["id", "totalXp"],
    withDeleted: true,
  });
  if (!student) throw new NotFoundException("Student not found");
  await manager.update(Student, studentId, { totalXp: student.totalXp + xp });
}
