import { NotFoundException } from "@nestjs/common";
import { EntityManager } from "typeorm";

import { awardXp } from "../../src/gamification/award-xp";

/**
 * A minimal stand-in for a transaction's manager: one student row, no
 * milestones. Records the update awardXp writes.
 */
function fakeManager(student: Record<string, unknown> | null) {
  const updates: Array<Record<string, unknown>> = [];
  const manager = {
    findOne: jest.fn().mockResolvedValue(student),
    find: jest.fn().mockResolvedValue([]),
    update: jest.fn(async (_entity: unknown, _id: string, data: Record<string, unknown>) => {
      updates.push(data);
    }),
  } as unknown as EntityManager;
  return { manager, updates };
}

const base = { id: "s1", mosqueId: "m1", totalXp: 90, currentLevel: 1, activeTitle: "beginner" };

describe("awardXp", () => {
  it("adds XP under a row lock and levels up with the new title", async () => {
    const { manager, updates } = fakeManager({ ...base });
    const result = await awardXp(manager, "s1", 250);

    expect(manager.findOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ lock: { mode: "pessimistic_write" } }),
    );
    expect(result).toMatchObject({ totalXp: 340, currentLevel: 3, levelUp: true });
    expect(updates[0]).toEqual({ totalXp: 340, currentLevel: 3, activeTitle: "learner" });
  });

  it("never lowers the level when XP is taken back", async () => {
    const { manager, updates } = fakeManager({ ...base, totalXp: 1000, currentLevel: 5 });
    const result = await awardXp(manager, "s1", -900);

    expect(result).toMatchObject({ totalXp: 100, currentLevel: 5, levelUp: false });
    expect(updates[0]).toEqual({ totalXp: 100, currentLevel: 5 });
  });

  it("keeps a title the student chose", async () => {
    const { manager, updates } = fakeManager({ ...base, activeTitle: "فارس الحلقة" });
    await awardXp(manager, "s1", 500);
    expect(updates[0]?.activeTitle).toBe("فارس الحلقة");
  });

  it("fails for an unknown student", async () => {
    const { manager } = fakeManager(null);
    await expect(awardXp(manager, "missing", 10)).rejects.toThrow(NotFoundException);
  });
});
