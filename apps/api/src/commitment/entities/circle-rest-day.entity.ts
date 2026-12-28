/**
 * Rest days a teacher declares for a circle (exams, a holiday, a trip). They
 * leave the circle's weekly goal, so a week of rest breaks nothing for the
 * students (ADR 0002). Event table: always one mosque.
 */

import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";

import { Circle } from "../../circles/entities/circle.entity";
import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";
import { User } from "../../users/entities/user.entity";

@Entity("circle_rest_day")
export class CircleRestDay extends BaseEntity {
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

  /** The first rest day (the mosque's date) */
  @Column({ name: "start_date", type: "date" })
  startDate!: string;

  /** The last rest day, the same as the first for one day */
  @Column({ name: "end_date", type: "date" })
  endDate!: string;

  /** Why, in the teacher's words (optional) */
  @Column({ type: "varchar", length: 100, nullable: true })
  reason!: string | null;

  @ManyToOne(() => User, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "created_by_id" })
  createdBy!: User | null;

  @Column({ name: "created_by_id", type: "uuid", nullable: true })
  createdById!: string | null;
}
