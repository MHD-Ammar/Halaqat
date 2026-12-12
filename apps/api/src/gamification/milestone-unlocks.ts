import { EntityManager, IsNull, LessThanOrEqual } from "typeorm";

import { MilestoneReward } from "./entities/milestone-reward.entity";
import { StudentMilestone } from "./entities/student-milestone.entity";

/**
 * Unlocks every milestone the student has reached and does not have yet.
 *
 * Tenant-aware: only platform defaults (mosque_id IS NULL) and the student's own
 * mosque's milestones are eligible. Shared by every XP path (quests, daily
 * submissions, recitations) so they all unlock the same way.
 *
 * Pass the transaction's manager when called inside one.
 */
export async function unlockEligibleMilestones(
  manager: EntityManager,
  studentId: string,
  mosqueId: string,
  newLevel: number,
): Promise<StudentMilestone[]> {
  const eligible = await manager.find(MilestoneReward, {
    where: [
      { targetLevel: LessThanOrEqual(newLevel), mosqueId: IsNull() },
      { targetLevel: LessThanOrEqual(newLevel), mosqueId },
    ],
  });
  if (eligible.length === 0) return [];

  const existing = await manager.find(StudentMilestone, { where: { studentId } });
  const existingIds = new Set(existing.map((sm) => sm.milestoneId));

  const missing = eligible.filter((m) => !existingIds.has(m.id));
  if (missing.length === 0) return [];

  return manager.save(
    StudentMilestone,
    missing.map((m) =>
      manager.create(StudentMilestone, {
        studentId,
        milestoneId: m.id,
        isClaimed: false,
        unlockedAt: new Date(),
      }),
    ),
  );
}
