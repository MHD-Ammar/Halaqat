import { NotFoundException } from "@nestjs/common";
import { EntityManager } from "typeorm";

import { awardXp, refundToBalance } from "../../src/gamification/award-xp";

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

const base = { id: "s1", mosqueId: "m1", totalXp: 90, earnedXp: 90, currentLevel: 1, activeTitle: "beginner" };

describe("awardXp", () => {
  it("adds XP under a row lock and levels up with the new title", async () => {
    const { manager, updates } = fakeManager({ ...base });
    const result = await awardXp(manager, "s1", 250);

    expect(manager.findOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ lock: { mode: "pessimistic_write" } }),
    );
    expect(result).toMatchObject({ totalXp: 340, earnedXp: 340, currentLevel: 3, levelUp: true });
    expect(updates[0]).toEqual({ totalXp: 340, earnedXp: 340, currentLevel: 3, activeTitle: "learner" });
  });

  it("never lowers the level when XP is taken back", async () => {
    const { manager, updates } = fakeManager({ ...base, totalXp: 1000, earnedXp: 1000, currentLevel: 5 });
    const result = await awardXp(manager, "s1", -900);

    expect(result).toMatchObject({ totalXp: 100, earnedXp: 100, currentLevel: 5, levelUp: false });
    expect(updates[0]).toEqual({ totalXp: 100, earnedXp: 100, currentLevel: 5 });
  });

  it("takes the level from what was earned, not from the store balance", async () => {
    // Spent most of it in the store: a small balance, but plenty earned
    const { manager, updates } = fakeManager({ ...base, totalXp: 10, earnedXp: 1200, currentLevel: 4 });
    const result = await awardXp(manager, "s1", 100);

    expect(result).toMatchObject({ totalXp: 110, earnedXp: 1300 });
    expect(result.currentLevel).toBeGreaterThan(4);
    expect(updates[0]).toMatchObject({ totalXp: 110, earnedXp: 1300 });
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

describe("refundToBalance", () => {
  it("gives XP back to the store balance only, under a row lock", async () => {
    const { manager, updates } = fakeManager({ ...base, totalXp: 100, earnedXp: 900 });
    await refundToBalance(manager, "s1", 50);
    expect(manager.findOne).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ lock: { mode: "pessimistic_write" } }),
    );
    expect(updates[0]).toEqual({ totalXp: 150 });
  });
});
