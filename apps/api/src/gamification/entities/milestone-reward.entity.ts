import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";

import { Mosque } from "../../mosques/entities/mosque.entity";

export enum RewardType {
  BONUS_XP = "BONUS_XP",
  AVATAR_FRAME = "AVATAR_FRAME",
  TITLE = "TITLE",
}

@Entity("milestone_rewards")
export class MilestoneReward {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "int" })
  targetLevel!: number;

  @Column({ type: "varchar" })
  title!: string;

  /** The English name, where the gift has one (the platform's do) */
  @Column({ name: "title_en", type: "varchar", length: 255, nullable: true })
  titleEn!: string | null;

  @Column({ type: "enum", enum: RewardType, default: RewardType.BONUS_XP })
  rewardType!: RewardType;

  // What the gift gives, by its kind (see levelGiftProblem): a whole number of
  // XP ("500"), one of the app's frame keys (AVATAR_FRAMES), or a title's text
  @Column({ type: "varchar" })
  rewardValue!: string;

  // ── Mosque scoping (tenant-aware config) ──────────────────────
  // null = platform default (visible to every mosque), set = mosque-specific.
  @ManyToOne(() => Mosque, { nullable: true, onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque | null;

  @Column({ name: "mosque_id", type: "uuid", nullable: true })
  @Index()
  mosqueId!: string | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  /** Set when an admin deletes the reward; students keep what they claimed. */
  @Index()
  @DeleteDateColumn()
  deletedAt!: Date | null;
}
