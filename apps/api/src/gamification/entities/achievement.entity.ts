import { QuestCategory } from "@halaqat/types";
import { Entity, Column, ManyToOne, JoinColumn, Index } from "typeorm";

import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";

export enum AchievementCriteriaType {
  TOTAL_QUESTS_CATEGORY = "TOTAL_QUESTS_CATEGORY",
  /** Old badges only: the daily streak is gone (ADR 0002), so none is earned or made now */
  STREAK_DAYS = "STREAK_DAYS",
  TOTAL_XP = "TOTAL_XP",
  /** Juz' memorized in full and held firmly (stability 85 or more); badges for real achievements (reference study, part 5) */
  JUZ_HELD = "JUZ_HELD",
  /** Weeks whose commitment was kept in full, not in a row */
  COMMITMENT_WEEKS = "COMMITMENT_WEEKS",
  /** Times the student came back after an absence */
  COMEBACKS = "COMEBACKS",
}

export enum AchievementRarity {
  COMMON = "COMMON",
  RARE = "RARE",
  EPIC = "EPIC",
  LEGENDARY = "LEGENDARY",
}

@Entity("achievement")
export class Achievement extends BaseEntity {
  @Column({ type: "varchar", length: 255 })
  title!: string;

  @Column({ type: "text" })
  description!: string;

  /** English title and description, where the badge has them (the platform's do) */
  @Column({ name: "title_en", type: "varchar", length: 255, nullable: true })
  titleEn!: string | null;

  @Column({ name: "description_en", type: "text", nullable: true })
  descriptionEn!: string | null;

  @Column({ name: "badge_icon", type: "varchar", length: 255 })
  badgeIcon!: string;

  @Column({
    name: "criteria_type",
    type: "enum",
    enum: AchievementCriteriaType,
  })
  criteriaType!: AchievementCriteriaType;

  @Column({ name: "criteria_target", type: "int" })
  criteriaTarget!: number;

  @Column({
    name: "criteria_category",
    type: "enum",
    enum: QuestCategory,
    nullable: true,
  })
  criteriaCategory!: QuestCategory | null;

  @Column({
    name: "rarity",
    type: "enum",
    enum: AchievementRarity,
    default: AchievementRarity.COMMON,
  })
  rarity!: AchievementRarity;

  // ── Mosque scoping (tenant-aware config) ──────────────────────
  // null = platform default (visible to every mosque), set = mosque-specific.
  @ManyToOne(() => Mosque, { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque | null;

  @Column({ name: "mosque_id", type: "uuid", nullable: true })
  @Index()
  mosqueId!: string | null;
}
