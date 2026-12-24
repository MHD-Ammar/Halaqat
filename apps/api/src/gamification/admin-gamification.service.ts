import { STREAK_BONUS_PAUSED, StoreItemType, clashesWithLevelTitle } from "@halaqat/types";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, Repository } from "typeorm";

import { awardXp } from "./award-xp";
import { Achievement, AchievementCriteriaType } from "./entities/achievement.entity";
import { EventQuest } from "./entities/event-quest.entity";
import { MilestoneReward, RewardType } from "./entities/milestone-reward.entity";
import { SeasonalEvent } from "./entities/seasonal-event.entity";
import { StoreItem } from "./entities/store-item.entity";
import { StorePurchase } from "./entities/store-purchase.entity";
import { isValidShieldPack, SHIELDS_PAUSED_MESSAGE, shieldsInUse, STREAK_BADGES_PAUSED_MESSAGE } from "./streak-shields";
import { Circle } from "../circles/entities/circle.entity";
import { writableFields } from "../common/utils/writable-fields";
import { Quest } from "../quests/entities/quest.entity";

/**
 * A title reward (store item or milestone) must not reuse a level title: the
 * next level-up would treat it as a level title and replace it.
 */
function assertNotLevelTitle(type: string | undefined, rewardValue: string | undefined) {
  if ((type === StoreItemType.TITLE || type === RewardType.TITLE) && clashesWithLevelTitle(rewardValue)) {
    throw new BadRequestException("This title is already a level title; choose another name");
  }
}

/** No new streak badge while the streak is paused: nobody could earn it. */
function assertStreakBadgesOpen(criteriaType: string | undefined) {
  if (criteriaType === AchievementCriteriaType.STREAK_DAYS && STREAK_BONUS_PAUSED) {
    throw new BadRequestException(STREAK_BADGES_PAUSED_MESSAGE);
  }
}

/** No new or reactivated shield while the streak is paused. */
function assertShieldsOnSale(type: string | undefined) {
  if (type === StoreItemType.STREAK_SHIELD && !shieldsInUse()) {
    throw new BadRequestException(SHIELDS_PAUSED_MESSAGE);
  }
}

/** A shield pack gives a whole number of shields a student could hold, or it could never be bought. */
function assertShieldPack(type: string | undefined, rewardValue: string | undefined) {
  if (type === StoreItemType.STREAK_SHIELD && !isValidShieldPack(rewardValue)) {
    throw new BadRequestException("A shield pack must give between 1 and 3 shields");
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
    const milestone = this.milestoneRepo.create({ ...writableFields(data), mosqueId });
    assertNotLevelTitle(milestone.rewardType, milestone.rewardValue);
    return this.milestoneRepo.save(milestone);
  }

  async updateMilestone(id: string, mosqueId: string, data: Partial<MilestoneReward>) {
    // Admins can only edit their own mosque's milestones, not platform defaults.
    const milestone = await this.milestoneRepo.findOne({ where: { id, mosqueId } });
    if (!milestone) throw new NotFoundException(`Milestone with ID ${id} not found`);
    const before = `${milestone.rewardType}|${milestone.rewardValue}`;
    Object.assign(milestone, writableFields(data));
    // Only a changed reward is checked, so an older reward stays editable
    if (`${milestone.rewardType}|${milestone.rewardValue}` !== before) {
      assertNotLevelTitle(milestone.rewardType, milestone.rewardValue);
    }
    return this.milestoneRepo.save(milestone);
  }

  async deleteMilestone(id: string, mosqueId: string) {
    const result = await this.milestoneRepo.softDelete({ id, mosqueId });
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
    assertStreakBadgesOpen(achievement.criteriaType);
    return this.achievementRepo.save(achievement);
  }

  async updateAchievement(id: string, mosqueId: string, data: Partial<Achievement>) {
    // Admins can only edit their own mosque's achievements, not platform defaults.
    const achievement = await this.achievementRepo.findOne({ where: { id, mosqueId } });
    if (!achievement) throw new NotFoundException(`Achievement with ID ${id} not found`);
    const before = achievement.criteriaType;
    Object.assign(achievement, writableFields(data));
    if (achievement.criteriaType !== before) assertStreakBadgesOpen(achievement.criteriaType);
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
    return this.storeItemRepo.find({
      where: { mosqueId },
      order: { xpCost: "ASC" },
    });
  }

  async createStoreItem(mosqueId: string, data: Partial<StoreItem>) {
    const item = this.storeItemRepo.create({ ...writableFields(data), mosqueId });
    assertShieldsOnSale(item.type);
    assertNotLevelTitle(item.type, item.rewardValue);
    assertShieldPack(item.type, item.rewardValue);
    return this.storeItemRepo.save(item);
  }

  async updateStoreItem(id: string, mosqueId: string, data: Partial<StoreItem>) {
    const item = await this.storeItemRepo.findOne({ where: { id, mosqueId } });
    if (!item) throw new NotFoundException(`Store item with ID ${id} not found`);
    const before = `${item.type}|${item.rewardValue}`;
    const wasActive = item.isActive;
    Object.assign(item, writableFields(data));
    // An old shield item can still be edited or turned off, but not turned on
    if (item.isActive && (!wasActive || item.type !== before.split("|")[0])) assertShieldsOnSale(item.type);
    // Only a changed reward is checked, so an older item stays editable
    if (`${item.type}|${item.rewardValue}` !== before) {
      assertNotLevelTitle(item.type, item.rewardValue);
      assertShieldPack(item.type, item.rewardValue);
    }
    return this.storeItemRepo.save(item);
  }

  async deleteStoreItem(id: string, mosqueId: string) {
    const result = await this.storeItemRepo.softDelete({ id, mosqueId });
    if (result.affected === 0) {
      throw new NotFoundException(`Store item with ID ${id} not found`);
    }
  }

  async toggleStoreItem(id: string, mosqueId: string) {
    const item = await this.storeItemRepo.findOne({ where: { id, mosqueId } });
    if (!item) throw new NotFoundException(`Store item with ID ${id} not found`);
    item.isActive = !item.isActive;
    if (item.isActive) assertShieldsOnSale(item.type);
    return this.storeItemRepo.save(item);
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
        // The refund counts as earned XP, so it can raise the level (levels
        // never go down, so spending never lowered it in the first place).
        await awardXp(manager, purchase.studentId, purchase.xpSpent);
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
