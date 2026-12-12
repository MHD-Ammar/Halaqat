import { EntityManager, In, IsNull, LessThanOrEqual } from "typeorm";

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

  // ON CONFLICT DO NOTHING: a concurrent award may unlock the same milestone;
  // the unique (student_id, milestone_id) index keeps one row.
  const missingIds = missing.map((m) => m.id);
  await manager
    .createQueryBuilder()
    .insert()
    .into(StudentMilestone)
    .values(
      missingIds.map((milestoneId) => ({
        studentId,
        milestoneId,
        isClaimed: false,
        unlockedAt: new Date(),
      })),
    )
    .orIgnore()
    .execute();

  return manager.find(StudentMilestone, {
    where: { studentId, milestoneId: In(missingIds) },
  });
}
