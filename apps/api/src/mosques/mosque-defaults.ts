/**
 * Defaults that make a new mosque usable on day one.
 *
 * - Platform defaults (quests, level milestones, achievements, league tiers)
 *   are shared by every mosque; `ensurePlatformDefaults` inserts any that are
 *   missing and never changes existing rows.
 * - `applyMosqueDefaults` gives one mosque its point rules, a starter store
 *   and an active daily challenge, once: it marks the mosque with
 *   `defaults_applied_at`, so an admin who later deletes a starter item does
 *   not get it back on the next restart.
 */

import { EntityManager, EntityTarget, IsNull, ObjectLiteral } from "typeorm";

import { STARTER_STORE_ITEMS, starterCampaign } from "./data/mosque-starter-kit";
import { Mosque } from "./entities/mosque.entity";
import { Campaign } from "../daily-challenge/entities/campaign.entity";
import {
  LEAGUE_TIERS,
  PLATFORM_ACHIEVEMENTS,
  PLATFORM_MILESTONES,
  PLATFORM_QUESTS,
} from "../gamification/data/platform-defaults";
import { Achievement } from "../gamification/entities/achievement.entity";
import { LeagueTier } from "../gamification/entities/league-tier.entity";
import { MilestoneReward } from "../gamification/entities/milestone-reward.entity";
import { StoreItem } from "../gamification/entities/store-item.entity";
import { defaultPointRuleRows } from "../points/data/point-rule.data";
import { PointRule } from "../points/entities/point-rule.entity";
import { Quest } from "../quests/entities/quest.entity";

async function insertMissing<T extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  rows: readonly Partial<T>[],
): Promise<void> {
  if (rows.length === 0) return;
  await manager.createQueryBuilder().insert().into(entity).values(rows as T[]).orIgnore().execute();
}

/**
 * Adds the platform rows (mosque_id NULL) that are missing. A row counts as
 * present when its id or its natural key (a quest's title, a milestone's
 * level) is already there, even soft-deleted, so a platform row made by hand
 * is never duplicated and one that was removed does not come back.
 */
async function insertMissingPlatformRows<T extends ObjectLiteral>(
  manager: EntityManager,
  entity: EntityTarget<T>,
  rows: readonly Partial<T>[],
  key: keyof T & string,
): Promise<void> {
  const existing = await manager
    .getRepository(entity)
    .createQueryBuilder("row")
    .withDeleted()
    .select(["row.id", `row.${key}`])
    .where("row.mosqueId IS NULL")
    .getMany();
  const ids = new Set(existing.map((row) => row.id));
  const keys = new Set<unknown>(existing.map((row) => row[key]));
  await insertMissing(
    manager,
    entity,
    rows.filter((row) => !ids.has(row.id) && !keys.has(row[key])),
  );
}

export async function ensurePlatformDefaults(manager: EntityManager): Promise<void> {
  await insertMissingPlatformRows(manager, Quest, PLATFORM_QUESTS.map((q) => ({ ...q, isActive: true })), "title");
  await insertMissingPlatformRows(manager, MilestoneReward, PLATFORM_MILESTONES, "targetLevel");
  await insertMissingPlatformRows(manager, Achievement, PLATFORM_ACHIEVEMENTS, "title");
  // League tiers are unique by rank, so the insert skips the ones that exist.
  await insertMissing(manager, LeagueTier, [...LEAGUE_TIERS]);
}

/**
 * Gives the mosque its starter defaults unless it already has them.
 * Locks the mosque row, so two app instances cannot both apply them.
 * Returns false when there was nothing to do.
 */
export async function applyMosqueDefaults(manager: EntityManager, mosqueId: string): Promise<boolean> {
  const mosque = await manager.findOne(Mosque, {
    where: { id: mosqueId, defaultsAppliedAt: IsNull() },
    lock: { mode: "pessimistic_write" },
  });
  if (!mosque) return false;

  await insertMissing(manager, PointRule, defaultPointRuleRows(mosqueId));

  // A mosque that already set up its own store or campaigns keeps them as they are.
  if (!(await manager.exists(StoreItem, { where: { mosqueId }, withDeleted: true }))) {
    await insertMissing(manager, StoreItem, STARTER_STORE_ITEMS.map((item) => ({ ...item, mosqueId })));
  }
  if (!(await manager.exists(Campaign, { where: { mosqueId }, withDeleted: true }))) {
    await manager.save(manager.create(Campaign, { ...starterCampaign(), mosqueId }));
  }

  await manager.update(Mosque, { id: mosqueId }, { defaultsAppliedAt: new Date() });
  return true;
}
