import { NotFoundException } from "@nestjs/common";
import { EntityManager } from "typeorm";

import { StudentMilestone } from "./entities/student-milestone.entity";
import { unlockEligibleMilestones } from "./milestone-unlocks";
import { calculateLevelFromXp } from "../common/constants/leveling-curve";
import { titleAfterLevelUp } from "../common/constants/student-titles";
import { Student } from "../students/entities/student.entity";

export interface AwardXpResult {
  totalXp: number;
  currentLevel: number;
  levelUp: boolean;
  unlockedMilestones: StudentMilestone[];
}

/**
 * Adds XP to a student under a row lock, recalculates the level, and on a
 * level-up updates the level title and unlocks milestones.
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
    select: ["id", "mosqueId", "totalXp", "currentLevel", "activeTitle"],
    // A removed (soft-deleted) student's XP still follows corrections to
    // their past submissions and refunds.
    withDeleted: true,
  });
  if (!student) throw new NotFoundException("Student not found");

  const totalXp = student.totalXp + xp;
  // Spending XP in the store never lowers the level, so never move it down here.
  const currentLevel = Math.max(student.currentLevel, calculateLevelFromXp(totalXp));
  const levelUp = currentLevel > student.currentLevel;

  let unlockedMilestones: StudentMilestone[] = [];
  const update: Partial<Student> = { totalXp, currentLevel };
  if (levelUp) {
    update.activeTitle = titleAfterLevelUp(student.activeTitle, currentLevel);
    unlockedMilestones = await unlockEligibleMilestones(manager, studentId, student.mosqueId, currentLevel);
  }
  await manager.update(Student, studentId, update);

  return { totalXp, currentLevel, levelUp, unlockedMilestones };
}
