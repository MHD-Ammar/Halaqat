/**
 * A goal the whole circle works toward together, such as "the circle reviews
 * 300 pages this month" (reference study, part 5: cooperation before
 * competition). Each student's share counts up to a weekly cap, so one strong
 * student can't carry the circle alone. Event table: always one mosque.
 */

import { CircleChallengeMetric } from "@halaqat/types";
import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";

import { Circle } from "../../circles/entities/circle.entity";
import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";
import { User } from "../../users/entities/user.entity";

@Entity("circle_challenge")
export class CircleChallenge extends BaseEntity {
  @ManyToOne(() => Circle, { onDelete: "CASCADE" })
  @JoinColumn({ name: "circle_id" })
  circle!: Circle;

  @Index()
  @Column({ name: "circle_id", type: "uuid" })
  circleId!: string;

  @ManyToOne(() => Mosque, { onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque;

  @Index()
  @Column({ name: "mosque_id", type: "uuid" })
  mosqueId!: string;

  /** What the circle counts: pages reviewed, new pages, or days attended */
  @Column({ type: "enum", enum: CircleChallengeMetric })
  metric!: CircleChallengeMetric;

  /** How much the whole circle aims for */
  @Column({ type: "int" })
  target!: number;

  /** The most one student's work counts each week (Saturday to Friday) */
  @Column({ name: "weekly_cap", type: "smallint" })
  weeklyCap!: number;

  /** The first day of the challenge (the mosque's date) */
  @Column({ name: "start_date", type: "date" })
  startDate!: string;

  /** The last day of the challenge */
  @Column({ name: "end_date", type: "date" })
  endDate!: string;

  /** The reward for the whole circle when it succeeds, in the staff's words */
  @Column({ type: "varchar", length: 200, nullable: true })
  reward!: string | null;

  @ManyToOne(() => User, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "created_by_id" })
  createdBy!: User | null;

  @Column({ name: "created_by_id", type: "uuid", nullable: true })
  createdById!: string | null;
}
