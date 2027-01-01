/**
 * Session Entity
 *
 * Represents a daily session/meeting of a study circle.
 */

import { SessionStatus } from "@halaqat/types";
import {
  Entity,
  Column,
  ManyToOne,
  OneToMany,
  JoinColumn,
  Index,
} from "typeorm";

import type { Attendance } from "./attendance.entity";
import { Circle } from "../../circles/entities/circle.entity";
import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";
// Types only: the entities name each other by string, so no import cycle at run time
import type { PointTransaction } from "../../points/entities/point-transaction.entity";
import type { Recitation } from "../../progress/entities/recitation.entity";

// Forward reference to avoid circular dependency

@Entity("session")
export class Session extends BaseEntity {
  /**
   * Date of the session (only date part matters)
   */
  @Column({ type: "date" })
  @Index()
  date!: Date;

  /**
   * General notes for the session
   */
  @Column({ type: "text", nullable: true })
  notes!: string | null;

  /**
   * Session status (OPEN/CLOSED)
   */
  @Column({
    type: "enum",
    enum: SessionStatus,
    default: SessionStatus.OPEN,
  })
  status!: SessionStatus;

  /**
   * The last time the circle's teacher saved this register on its own day
   * (in the mosque's zone); an admin's or supervisor's correction doesn't move it. A row added after it is a student who joined later, who
   * wasn't on the teacher's screen; a save on a later day doesn't move it.
   */
  @Column({ name: "day_saved_at", type: "timestamp", nullable: true })
  daySavedAt!: Date | null;

  /**
   * The circle this session belongs to
   */
  @ManyToOne(() => Circle, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "circle_id" })
  circle!: Circle;

  /**
   * Foreign key for the circle
   */
  @Column({ name: "circle_id", type: "uuid" })
  @Index()
  circleId!: string;

  /**
   * Attendance records for this session
   */
  @OneToMany("Attendance", "session", { cascade: true })
  attendances!: Attendance[];

  /**
   * The mosque where this session took place
   * Relationship: Many Sessions -> One Mosque
   */
  @ManyToOne(() => Mosque, (mosque) => mosque.sessions, {
    onDelete: "CASCADE",
    nullable: false,
  })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque;

  /**
   * Foreign key for the mosque
   */
  @Column({ name: "mosque_id", type: "uuid" })
  @Index()
  mosqueId!: string;

  /**
   * Recitations recorded during this session
   */
  @OneToMany("Recitation", "session", { cascade: true })
  recitations!: Recitation[];

  /**
   * Point transactions recorded during this session
   */
  @OneToMany("PointTransaction", "session", { cascade: true })
  pointTransactions!: PointTransaction[];
}
