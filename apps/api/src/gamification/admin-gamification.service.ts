import { SELLABLE_STORE_ITEM_TYPES, STORE_FORM_MESSAGES, StoreItemType, xpInWesternDigits } from "@halaqat/types";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { FindOptionsWhere, IsNull, ObjectLiteral, Repository } from "typeorm";
import type { QueryDeepPartialEntity } from "typeorm/query-builder/QueryPartialEntity";

import { refundToBalance } from "./award-xp";
import { Achievement, AchievementCriteriaType } from "./entities/achievement.entity";
import { EventQuest } from "./entities/event-quest.entity";
import { MilestoneReward, RewardType } from "./entities/milestone-reward.entity";
import { SeasonalEvent } from "./entities/seasonal-event.entity";
import { StoreItem } from "./entities/store-item.entity";
import { StorePurchase } from "./entities/store-purchase.entity";
import { assertGiftValue, assertNotLevelTitle, assertStoreValue, assertValueWithKind, trimmed } from "./reward-rules";
import { Circle } from "../circles/entities/circle.entity";
import { writableFields } from "../common/utils/writable-fields";
import { Quest } from "../quests/entities/quest.entity";

/**
 * Writes only the given fields of a mosque's row that is still there (a row
 * deleted meanwhile is a 404), so changes saved meanwhile by someone else stay.
 * Answers whether it wrote: false only when `stillHolds` no longer matches.
 */
async function writeOnly<T extends ObjectLiteral & { id: string; mosqueId: string | null; deletedAt: Date | null }>(
  repo: Repository<T>,
  id: string,
  mosqueId: string,
  changes: QueryDeepPartialEntity<T>,
  label: string,
  /** More the row must still hold for the write (a value read before): false when it doesn't */
  stillHolds?: FindOptionsWhere<T>,
): Promise<boolean> {
  if (Object.keys(changes).length === 0) return true;
  const where = { id, mosqueId, deletedAt: IsNull() } as unknown as FindOptionsWhere<T>;
  const result = await repo.update({ ...where, ...stillHolds }, changes);
  if (result.affected !== 0) return true;
  // (the row may be gone, a 404, or hold another value now)
  if (!stillHolds || !(await repo.exists({ where }))) throw new NotFoundException(`${label} with ID ${id} not found`);
  return false;
}

/** No new streak badge: the daily streak is gone (ADR 0002), so nobody could earn it. */
function assertNotStreakBadge(criteriaType: string | undefined) {
  if (criteriaType === AchievementCriteriaType.STREAK_DAYS) {
    throw new BadRequestException("Streak badges can't be made: the daily streak was removed");
  }
}

@Injectable()
export class AdminGamificationService {
  constructor(
    @InjectRepository(Quest)
    private readonly questRepo: Repository<Quest>,
    @InjectRepository(MilestoneReward)
    private readonly milestoneRepo: Repository<MilestoneReward>,
    @InjectRepository(Achievement)
    private readonly achievementRepo: Repository<Achievement>,
    @InjectRepository(StoreItem)
    private readonly storeItemRepo: Repository<StoreItem>,
    @InjectRepository(SeasonalEvent)
    private readonly eventRepo: Repository<SeasonalEvent>,
    @InjectRepository(EventQuest)
    private readonly eventQuestRepo: Repository<EventQuest>,
    @InjectRepository(StorePurchase)
    private readonly purchaseRepo: Repository<StorePurchase>,
    @InjectRepository(Circle)
    private readonly circleRepo: Repository<Circle>,
  ) {}

  // --- Quests ---
  async getQuests(mosqueId: string) {
    // Platform defaults (mosque_id IS NULL) + this mosque's own quests.
    return this.questRepo.find({
      where: [{ mosqueId: IsNull() }, { mosqueId }],
      order: { createdAt: "DESC" },
    });
  }

  /** A quest may only target a circle of the admin's own mosque. */
  private async assertOwnCircle(circleId: string | null | undefined, mosqueId: string) {
    if (!circleId) return;
    const exists = await this.circleRepo.exists({ where: { id: circleId, mosqueId } });
    if (!exists) throw new NotFoundException(`Circle with ID ${circleId} not found`);
  }

  async createQuest(mosqueId: string, data: Partial<Quest>) {
    await this.assertOwnCircle(data.circleId, mosqueId);
    const quest = this.questRepo.create({ ...writableFields(data, ["circle"]), mosqueId });
    return this.questRepo.save(quest);
  }

  async updateQuest(id: string, mosqueId: string, data: Partial<Quest>) {
    // Admins can only edit their own mosque's quests, not platform defaults.
    const quest = await this.questRepo.findOne({ where: { id, mosqueId } });
    if (!quest) throw new NotFoundException(`Quest with ID ${id} not found`);
    await this.assertOwnCircle(data.circleId, mosqueId);
    Object.assign(quest, writableFields(data, ["circle"]));
    return this.questRepo.save(quest);
  }

  async deleteQuest(id: string, mosqueId: string) {
    const result = await this.questRepo.softDelete({ id, mosqueId });
    if (result.affected === 0) {
      throw new NotFoundException(`Quest with ID ${id} not found`);
    }
  }

  // --- Milestones ---
  async getMilestones(mosqueId: string) {
    // Platform defaults (mosque_id IS NULL) + this mosque's own milestones.
    return this.milestoneRepo.find({
      where: [{ mosqueId: IsNull() }, { mosqueId }],
      order: { targetLevel: "ASC" },
    });
  }

  async createMilestone(mosqueId: string, data: Partial<MilestoneReward>) {
    const milestone = trimmed(this.milestoneRepo.create({ ...writableFields(data), mosqueId }));
    // A gift sent with no type is an extra-XP gift (the column's default), checked as saved
    milestone.rewardType ??= RewardType.BONUS_XP;
    assertNotLevelTitle(milestone.rewardType, milestone.rewardValue);
    assertGiftValue(milestone.rewardType, milestone.rewardValue);
    return this.milestoneRepo.save(xpInWesternDigits(milestone.rewardType, milestone));
  }

  async updateMilestone(id: string, mosqueId: string, data: Partial<MilestoneReward>) {
    // Admins can only edit their own mosque's milestones, not platform defaults.
    const milestone = await this.milestoneRepo.findOne({ where: { id, mosqueId } });
    if (!milestone) throw new NotFoundException(`Milestone with ID ${id} not found`);
    // Compared trimmed, as it is saved: an older gift renamed alone is unchanged
    const before = `${milestone.rewardType}|${milestone.rewardValue.trim()}`;
    assertValueWithKind(data.rewardType, data.rewardValue);
    const changes = trimmed(writableFields(data));
    const after = { ...milestone, ...changes };
    // Only a changed reward is checked, so an older reward stays editable
    if (`${after.rewardType}|${after.rewardValue.trim()}` !== before) {
      assertNotLevelTitle(after.rewardType, after.rewardValue);
      assertGiftValue(after.rewardType, after.rewardValue);
    }
    xpInWesternDigits(after.rewardType, changes);
    // Only the sent fields are written, so another admin's change meanwhile stays
    await writeOnly(this.milestoneRepo, id, mosqueId, changes, "Milestone");
    return this.milestoneRepo.findOneOrFail({ where: { id, mosqueId } });
  }

  async deleteMilestone(id: string, mosqueId: string) {
    // (a gift already deleted is a 404, and keeps the time it was first deleted)
    const result = await this.milestoneRepo.softDelete({ id, mosqueId, deletedAt: IsNull() });
    if (result.affected === 0) {
      throw new NotFoundException(`Milestone with ID ${id} not found`);
    }
  }

  // --- Achievements ---
  async getAchievements(mosqueId: string) {
    // Platform defaults (mosque_id IS NULL) + this mosque's own achievements.
    return this.achievementRepo.find({
      where: [{ mosqueId: IsNull() }, { mosqueId }],
      order: { createdAt: "DESC" },
    });
  }

  async createAchievement(mosqueId: string, data: Partial<Achievement>) {
    const achievement = this.achievementRepo.create({ ...writableFields(data), mosqueId });
    assertNotStreakBadge(achievement.criteriaType);
    return this.achievementRepo.save(achievement);
  }

  async updateAchievement(id: string, mosqueId: string, data: Partial<Achievement>) {
    // Admins can only edit their own mosque's achievements, not platform defaults.
    const achievement = await this.achievementRepo.findOne({ where: { id, mosqueId } });
    if (!achievement) throw new NotFoundException(`Achievement with ID ${id} not found`);
    const before = achievement.criteriaType;
    Object.assign(achievement, writableFields(data));
    if (achievement.criteriaType !== before) assertNotStreakBadge(achievement.criteriaType);
    return this.achievementRepo.save(achievement);
  }

  async deleteAchievement(id: string, mosqueId: string) {
    const result = await this.achievementRepo.softDelete({ id, mosqueId });
    if (result.affected === 0) {
      throw new NotFoundException(`Achievement with ID ${id} not found`);
    }
  }

  // --- Store Items ---
  async getStoreItems(mosqueId: string) {
    const items = await this.storeItemRepo.find({
      where: { mosqueId },
      order: { xpCost: "ASC" },
    });
    // Kinds no longer sold (an old shield left over) aren't part of the store
    return items.filter((item) => SELLABLE_STORE_ITEM_TYPES.includes(item.type));
  }

  async createStoreItem(mosqueId: string, data: Partial<StoreItem>) {
    const item = trimmed(this.storeItemRepo.create({ ...writableFields(data), mosqueId }));
    assertNotLevelTitle(item.type, item.rewardValue);
    assertStoreValue(item.type, item.rewardValue);
    return this.storeItemRepo.save(xpInWesternDigits(item.type, item));
  }

  async updateStoreItem(id: string, mosqueId: string, { stockWas, ...data }: Partial<StoreItem> & { stockWas?: number | null }) {
    const item = await this.storeItemRepo.findOne({ where: { id, mosqueId } });
    if (!item) throw new NotFoundException(`Store item with ID ${id} not found`);
    const before = `${item.type}|${(item.rewardValue ?? "").trim()}`;
    assertValueWithKind(data.type, data.rewardValue);
    // A new stock says what it was read at, so it can't write over a purchase made meanwhile
    if (data.stock !== undefined && stockWas === undefined) throw new BadRequestException(STORE_FORM_MESSAGES.stockWithRead);
    const changes = trimmed(writableFields(data));
    const after = { ...item, ...changes };
    // Only a changed reward is checked (compared trimmed, as it is saved), so an older item stays editable
    if (`${after.type}|${(after.rewardValue ?? "").trim()}` !== before) {
      assertNotLevelTitle(after.type, after.rewardValue);
      assertStoreValue(after.type, after.rewardValue);
    }
    xpInWesternDigits(after.type, changes);
    // Only the sent fields are written, so a purchase meanwhile keeps its stock;
    // a new stock is written only while the item holds the stock the admin read
    const stockRead = changes.stock !== undefined ? { stock: stockWas === null || stockWas === undefined ? IsNull() : stockWas } : undefined;
    const written = await writeOnly(this.storeItemRepo, id, mosqueId, changes, "Store item", stockRead);
    if (!written) throw new ConflictException(STORE_FORM_MESSAGES.stockMoved);
    return this.storeItemRepo.findOneOrFail({ where: { id, mosqueId } });
  }

  async deleteStoreItem(id: string, mosqueId: string) {
    // (an item already deleted is a 404, and keeps the time it was first deleted)
    const result = await this.storeItemRepo.softDelete({ id, mosqueId, deletedAt: IsNull() });
    if (result.affected === 0) {
      throw new NotFoundException(`Store item with ID ${id} not found`);
    }
  }

  /** Puts an item on sale or takes it off, as the admin's switch says (not a flip of what the server holds) */
  async setStoreItemActive(id: string, mosqueId: string, isActive: boolean) {
    // (only this field is written, so a purchase meanwhile keeps its stock)
    await writeOnly(this.storeItemRepo, id, mosqueId, { isActive }, "Store item");
    return this.storeItemRepo.findOneOrFail({ where: { id, mosqueId } });
  }

  // --- Seasonal Events ---
  async getEvents(mosqueId: string) {
    return this.eventRepo.find({
      where: { mosqueId },
      order: { startsAt: "DESC" },
    });
  }

  async createEvent(mosqueId: string, data: Partial<SeasonalEvent>) {
    const event = this.eventRepo.create({ ...writableFields(data), mosqueId });
    return this.eventRepo.save(event);
  }

  async updateEvent(id: string, mosqueId: string, data: Partial<SeasonalEvent>) {
    const event = await this.eventRepo.findOne({ where: { id, mosqueId } });
    if (!event) throw new NotFoundException(`Event with ID ${id} not found`);
    Object.assign(event, writableFields(data));
    return this.eventRepo.save(event);
  }

  async deleteEvent(id: string, mosqueId: string) {
    const result = await this.eventRepo.softDelete({ id, mosqueId });
    if (result.affected === 0) {
      throw new NotFoundException(`Event with ID ${id} not found`);
    }
  }

  /** Throws unless the event belongs to the admin's mosque. */
  private async assertOwnEvent(eventId: string, mosqueId: string) {
    const exists = await this.eventRepo.exists({ where: { id: eventId, mosqueId } });
    if (!exists) throw new NotFoundException(`Event with ID ${eventId} not found`);
  }

  async addQuestToEvent(eventId: string, mosqueId: string, questId: string, bonusXp: number = 0) {
    await this.assertOwnEvent(eventId, mosqueId);
    // Only quests this mosque can see: platform defaults or its own.
    const questVisible = await this.questRepo.exists({
      where: [
        { id: questId, mosqueId: IsNull() },
        { id: questId, mosqueId },
      ],
    });
    if (!questVisible) throw new NotFoundException(`Quest with ID ${questId} not found`);
    const eventQuest = this.eventQuestRepo.create({ eventId, questId, bonusXp });
    return this.eventQuestRepo.save(eventQuest);
  }

  async removeQuestFromEvent(eventId: string, mosqueId: string, questId: string) {
    await this.assertOwnEvent(eventId, mosqueId);
    const result = await this.eventQuestRepo.delete({ eventId, questId });
    if (result.affected === 0) {
      throw new NotFoundException(`Quest ${questId} not found in event ${eventId}`);
    }
  }

  async getEventQuests(eventId: string, mosqueId: string) {
    await this.assertOwnEvent(eventId, mosqueId);
    const links = await this.eventQuestRepo.find({
      where: { eventId },
      relations: ["quest"],
    });
    // A deleted quest loads as null; its link stays for the history only
    return links.filter((link) => link.quest);
  }

  // --- Store Fulfillments ---
  async getPendingFulfillments(mosqueId: string) {
    const purchases = await this.purchaseRepo.find({
      where: {
        item: { type: StoreItemType.REAL_WORLD, mosqueId },
        fulfillmentStatus: "pending",
      },
      relations: ["item", "student"],
      order: { purchasedAt: "ASC" },
      // A deleted store item still has purchases to hand over or cancel
      withDeleted: true,
    });

    // withDeleted also brings back removed students; their prizes are not handed over
    return purchases.filter((p) => !p.student.deletedAt).map((p) => ({
      id: p.id,
      studentName: p.student.name,
      studentId: p.studentId,
      itemName: p.item.nameAr,
      itemIcon: p.item.icon,
      xpSpent: p.xpSpent,
      purchasedAt: p.purchasedAt.toISOString(),
      fulfillmentStatus: p.fulfillmentStatus,
    }));
  }

  async updateFulfillmentStatus(
    id: string,
    mosqueId: string,
    status: "fulfilled" | "cancelled",
    notes?: string,
  ) {
    return this.purchaseRepo.manager.transaction(async (manager) => {
      // Lock the purchase so two cancels at the same time cannot both refund
      const purchase = await manager.findOne(StorePurchase, {
        where: { id },
        lock: { mode: "pessimistic_write" },
      });
      if (!purchase) throw new NotFoundException("Purchase not found");
      const item = await manager.findOne(StoreItem, { where: { id: purchase.itemId }, withDeleted: true });
      if (item?.mosqueId !== mosqueId) throw new NotFoundException("Purchase not found");

      // A purchase is handled once: handed over or cancelled. So the XP is
      // refunded once, and never for a prize that was already handed over.
      if (purchase.fulfillmentStatus !== "pending") {
        throw new BadRequestException("This purchase was already handled");
      }
      if (status === "cancelled") {
        // The XP goes back to the store balance only: it was earned once already
        await refundToBalance(manager, purchase.studentId, purchase.xpSpent);
        // The unit goes back on the shelf for another student
        if (item.stock !== null) {
          await manager.increment(StoreItem, { id: item.id }, "stock", 1);
        }
      }

      purchase.fulfillmentStatus = status;
      purchase.fulfillmentNotes = notes ?? null;
      if (status === "fulfilled") {
        purchase.fulfilledAt = new Date();
      }
      return manager.save(purchase);
    });
  }
}
