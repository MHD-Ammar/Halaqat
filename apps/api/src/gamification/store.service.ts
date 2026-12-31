import { LEVEL_GIFT_MESSAGES, levelGiftXp, SELLABLE_STORE_ITEM_TYPES, storeItemProblem, StoreItemType } from '@halaqat/types';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, IsNull, Not } from 'typeorm';

import { AchievementService } from './achievement.service';
import { awardXp, type AwardXpResult } from './award-xp';
import { Achievement } from './entities/achievement.entity';
import { StoreItem } from './entities/store-item.entity';
import { StorePurchase } from './entities/store-purchase.entity';
import { StudentMilestone } from './entities/student-milestone.entity';
import { Student } from '../students/entities/student.entity';

export interface StoreItemWithStatus extends StoreItem {
  studentPurchaseCount: number;
  canAfford: boolean;
  meetsLevelReq: boolean;
  withinLimit: boolean;
  inStock: boolean;
  canPurchase: boolean;
}

export interface PurchaseResult {
  success: boolean;
  newTotalXp: number;
  itemName: string;
  itemType: StoreItemType;
  /** The XP an XP boost gave (0 for anything else) */
  xpGained: number;
  levelUp: boolean;
  /** The level and everything earned after the purchase */
  newLevel: number;
  newEarnedXp: number;
  /** The level gifts an XP boost reached */
  unlockedMilestones: StudentMilestone[];
  /** The badges an XP boost reached */
  newAchievements: Achievement[];
}

@Injectable()
export class StoreService {
  constructor(
    @InjectRepository(StoreItem) private itemRepo: Repository<StoreItem>,
    @InjectRepository(StorePurchase) private purchaseRepo: Repository<StorePurchase>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    private dataSource: DataSource,
    private readonly achievementService: AchievementService,
  ) {}

  /** Get all active store items for a mosque, with purchase count per student */
  async getStoreItems(studentId: string, mosqueId: string): Promise<StoreItemWithStatus[]> {
    const items = await this.itemRepo.find({
      where: { mosqueId, isActive: true },
      order: { xpCost: 'ASC' },
    });

    const student = await this.studentRepo.findOne({ where: { id: studentId } });
    if (!student) throw new NotFoundException('Student not found');

    const purchases = await this.purchaseRepo.find({
      where: { studentId },
    });

    // Only kinds still sold (an old shield row left over is never listed), and
    // only items that can give what they sell (one set up wrongly waits for the admin)
    return items
      .filter(item => SELLABLE_STORE_ITEM_TYPES.includes(item.type) && storeItemProblem(item.type, item.rewardValue) === null)
      .map(item => {
      // A cancelled purchase was refunded, so it no longer counts toward the limit
      const studentPurchaseCount = purchases.filter(
        p => p.itemId === item.id && p.fulfillmentStatus !== 'cancelled',
      ).length;
      const canAfford = student.totalXp >= item.xpCost;
      const meetsLevelReq = student.currentLevel >= item.minLevel;
      const withinLimit = item.maxPerStudent === null || studentPurchaseCount < item.maxPerStudent;
      const inStock = item.stock === null || item.stock > 0;

      // Each reason is sent so the store can say why an item can't be bought
      return {
        ...item,
        studentPurchaseCount,
        canAfford,
        meetsLevelReq,
        withinLimit,
        inStock,
        canPurchase: canAfford && meetsLevelReq && withinLimit && inStock,
      };
    });
  }

  /** Purchase an item — deduct XP and apply the reward */
  async purchaseItem(studentId: string, itemId: string): Promise<PurchaseResult> {
    const result = await this.purchaseInTransaction(studentId, itemId);
    // An XP boost can reach badges, checked once the purchase is saved and its
    // connection is back in the pool (holding both could use the pool up)
    const newAchievements = result.xpGained > 0 ? await this.achievementService.badgesAfterXp(studentId) : [];
    return { ...result, newAchievements };
  }

  /** The purchase itself, in one transaction: the XP spent, the reward given, the purchase kept */
  private async purchaseInTransaction(studentId: string, itemId: string): Promise<Omit<PurchaseResult, "newAchievements">> {
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const student = await queryRunner.manager.findOne(Student, {
        where: { id: studentId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!student) throw new NotFoundException('Student not found');

      // Only items from the student's own mosque can be bought. Lock the row so
      // two students can't both buy the last unit of a limited-stock item.
      const item = await queryRunner.manager.findOne(StoreItem, {
        where: { id: itemId, mosqueId: student.mosqueId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!item) throw new NotFoundException('Item not found');
      if (!item.isActive || !SELLABLE_STORE_ITEM_TYPES.includes(item.type)) {
        throw new BadRequestException('Item is not available');
      }
      // An item set up wrongly would take XP for nothing (checked before anything changes)
      if (storeItemProblem(item.type, item.rewardValue)) {
        throw new UnprocessableEntityException(LEVEL_GIFT_MESSAGES.misconfigured);
      }

      // Validate purchase
      if (student.totalXp < item.xpCost) throw new BadRequestException('Not enough XP');
      if (student.currentLevel < item.minLevel) throw new BadRequestException('Level too low');

      if (item.maxPerStudent !== null) {
        // Cancelled purchases were refunded, so they don't count
        const count = await queryRunner.manager.count(StorePurchase, {
          where: [
            { studentId, itemId, fulfillmentStatus: IsNull() },
            { studentId, itemId, fulfillmentStatus: Not('cancelled') },
          ],
        });
        if (count >= item.maxPerStudent) throw new BadRequestException('Purchase limit reached');
      }

      if (item.stock !== null) {
        if (item.stock <= 0) throw new BadRequestException('Out of stock');
        item.stock -= 1;
        await queryRunner.manager.save(item);
      }

      // Deduct XP
      student.totalXp -= item.xpCost;
      // NOTE: Do NOT recalculate level downward — XP spending doesn't lose levels

      // Apply the reward
      switch (item.type) {
        case StoreItemType.AVATAR_FRAME:
          student.activeAvatarFrame = item.rewardValue.trim();
          break;
        case StoreItemType.TITLE:
          student.activeTitle = item.rewardValue.trim();
          break;
        case StoreItemType.DOUBLE_XP:
          // Store a "double XP until" timestamp (would need a new column).
          // For now, bonus XP equal to rewardValue is granted after the save below.
          break;
        case StoreItemType.REAL_WORLD:
          // No automatic application — admin fulfills manually
          break;
      }

      await queryRunner.manager.save(student);

      let newTotalXp = student.totalXp;
      let boost: AwardXpResult | null = null;
      if (item.type === StoreItemType.DOUBLE_XP) {
        // storeItemProblem has checked it
        boost = await awardXp(queryRunner.manager, studentId, levelGiftXp(item.rewardValue)!);
        newTotalXp = boost.totalXp;
      }

      // Record purchase
      const purchase = queryRunner.manager.create(StorePurchase, {
        studentId,
        itemId,
        xpSpent: item.xpCost,
        fulfillmentStatus: item.type === StoreItemType.REAL_WORLD ? 'pending' : null,
      });
      await queryRunner.manager.save(purchase);

      await queryRunner.commitTransaction();

      return {
        success: true,
        newTotalXp,
        itemName: item.nameAr,
        itemType: item.type,
        // An XP boost can lift the level (its window, the gifts it reached)
        xpGained: boost ? levelGiftXp(item.rewardValue)! : 0,
        levelUp: boost?.levelUp ?? false,
        newLevel: boost?.currentLevel ?? student.currentLevel,
        newEarnedXp: boost?.earnedXp ?? student.earnedXp,
        unlockedMilestones: boost?.unlockedMilestones ?? [],
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  /** Get purchase history for a student */
  async getStudentPurchases(studentId: string) {
    const purchases = await this.purchaseRepo.find({
      where: { studentId },
      relations: ['item'],
      order: { purchasedAt: 'DESC' },
      // Purchases of an item the admin later deleted stay in the history
      withDeleted: true,
    });

    return purchases.map(p => ({
      id: p.id,
      itemName: p.item.nameAr,
      itemNameEn: p.item.name,
      itemIcon: p.item.icon,
      itemType: p.item.type,
      xpSpent: p.xpSpent,
      purchasedAt: p.purchasedAt.toISOString(),
      fulfillmentStatus: p.fulfillmentStatus,
      fulfillmentNotes: p.fulfillmentNotes,
      fulfilledAt: p.fulfilledAt?.toISOString() ?? null,
    }));
  }
}
