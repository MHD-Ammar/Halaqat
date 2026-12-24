import { StoreItemType } from '@halaqat/types';
import {
  Injectable,
  NotFoundException,
  BadRequestException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, IsNull, Not } from 'typeorm';

import { awardXp } from './award-xp';
import { StoreItem } from './entities/store-item.entity';
import { StorePurchase } from './entities/store-purchase.entity';
import { hasShieldRoom, MAX_STREAK_SHIELDS, SHIELDS_PAUSED_MESSAGE, shieldsInItem, shieldsOnSale } from './streak-shields';
import { Student } from '../students/entities/student.entity';

export interface StoreItemWithStatus extends StoreItem {
  studentPurchaseCount: number;
  canAfford: boolean;
  meetsLevelReq: boolean;
  withinLimit: boolean;
  inStock: boolean;
  /** False for a shield pack that doesn't fit under the shield limit */
  hasShieldRoom: boolean;
  canPurchase: boolean;
}

export interface PurchaseResult {
  success: boolean;
  newTotalXp: number;
  itemName: string;
  itemType: StoreItemType;
}

@Injectable()
export class StoreService {
  constructor(
    @InjectRepository(StoreItem) private itemRepo: Repository<StoreItem>,
    @InjectRepository(StorePurchase) private purchaseRepo: Repository<StorePurchase>,
    @InjectRepository(Student) private studentRepo: Repository<Student>,
    private dataSource: DataSource,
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

    // Shields aren't sold while the streak is paused (ADR 0001)
    const forSale = items.filter(item => item.type !== StoreItemType.STREAK_SHIELD || shieldsOnSale());
    return forSale.map(item => {
      // A cancelled purchase was refunded, so it no longer counts toward the limit
      const studentPurchaseCount = purchases.filter(
        p => p.itemId === item.id && p.fulfillmentStatus !== 'cancelled',
      ).length;
      const canAfford = student.totalXp >= item.xpCost;
      const meetsLevelReq = student.currentLevel >= item.minLevel;
      const withinLimit = item.maxPerStudent === null || studentPurchaseCount < item.maxPerStudent;
      const inStock = item.stock === null || item.stock > 0;
      // A shield pack must fit under the most shields a student may hold
      const hasRoom =
        item.type !== StoreItemType.STREAK_SHIELD ||
        hasShieldRoom(student.streakShields ?? 0, shieldsInItem(item.rewardValue));

      // Each reason is sent so the store can say why an item can't be bought
      return {
        ...item,
        studentPurchaseCount,
        canAfford,
        meetsLevelReq,
        withinLimit,
        inStock,
        hasShieldRoom: hasRoom,
        canPurchase: canAfford && meetsLevelReq && withinLimit && inStock && hasRoom,
      };
    });
  }

  /** Purchase an item — deduct XP and apply the reward */
  async purchaseItem(studentId: string, itemId: string): Promise<PurchaseResult> {
    // Use transaction for atomicity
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
      if (!item.isActive) throw new BadRequestException('Item is not available');

      // Validate purchase
      if (student.totalXp < item.xpCost) throw new BadRequestException('Not enough XP');
      if (student.currentLevel < item.minLevel) throw new BadRequestException('Level too low');
      if (item.type === StoreItemType.STREAK_SHIELD) {
        if (!shieldsOnSale()) throw new BadRequestException(SHIELDS_PAUSED_MESSAGE);
        const shields = student.streakShields ?? 0;
        if (shields >= MAX_STREAK_SHIELDS) throw new BadRequestException('You already have the most shields');
        if (!hasShieldRoom(shields, shieldsInItem(item.rewardValue))) {
          throw new BadRequestException('This shield pack is more than the shields you have room for');
        }
      }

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
        case StoreItemType.STREAK_SHIELD:
          student.streakShields = (student.streakShields ?? 0) + shieldsInItem(item.rewardValue);
          break;
        case StoreItemType.AVATAR_FRAME:
          student.activeAvatarFrame = item.rewardValue;
          break;
        case StoreItemType.TITLE:
          student.activeTitle = item.rewardValue;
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
      if (item.type === StoreItemType.DOUBLE_XP) {
        const bonusXp = parseInt(item.rewardValue, 10);
        if (isNaN(bonusXp) || bonusXp <= 0) {
          // Rolls back the purchase so the student keeps their XP
          throw new UnprocessableEntityException('This item is misconfigured; ask your mosque admin');
        }
        newTotalXp = (await awardXp(queryRunner.manager, studentId, bonusXp)).totalXp;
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
