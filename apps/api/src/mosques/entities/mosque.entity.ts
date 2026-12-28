/**
 * Mosque Entity
 *
 * Represents a mosque in the multi-tenant Halaqat system.
 * Each user belongs to one mosque, identified by a unique invite code.
 */

import { ExamRules } from "@halaqat/types";
import { Entity, Column, Index, OneToMany } from "typeorm";

import { Circle } from "../../circles/entities/circle.entity";
import { BaseEntity } from "../../common/entities/base.entity";
import { Exam } from "../../exams/entities/exam.entity";
import { Session } from "../../sessions/entities/session.entity";
import { Student } from "../../students/entities/student.entity";
import { User } from "../../users/entities/user.entity";

@Entity("mosque")
export class Mosque extends BaseEntity {
  /**
   * Name of the mosque
   */
  @Column()
  name!: string;

  /**
   * Unique 6-character invite code for registration
   */
  @Column({ type: "varchar", length: 6, unique: true })
  @Index()
  code!: string;

  /**
   * Users belonging to this mosque (Admins, Teachers, Examiners)
   */
  @OneToMany(() => User, (user) => user.mosque)
  users!: User[];

  /**
   * Study circles within this mosque
   */
  @OneToMany(() => Circle, (circle) => circle.mosque)
  circles!: Circle[];

  /**
   * Students enrolled at this mosque
   */
  @OneToMany(() => Student, (student) => student.mosque)
  students!: Student[];

  /**
   * Daily sessions conducted at this mosque
   */
  @OneToMany(() => Session, (session) => session.mosque)
  sessions!: Session[];

  /**
   * Exams conducted at this mosque
   */
  @OneToMany(() => Exam, (exam) => exam.mosque)
  exams!: Exam[];

  /**
   * Weekly limit for manual points a teacher can award
   * Applies only to discretionary rewards (not system rules like Recitation)
   */
  @Column({ default: 20 })
  manualPointLimit!: number;

  /**
   * When the mosque got its starter defaults (point rules, store, daily
   * challenge). NULL = not yet; they are applied on creation or at the next
   * app start. See mosque-defaults.ts.
   */
  @Column({ name: "defaults_applied_at", type: "timestamptz", nullable: true })
  defaultsAppliedAt!: Date | null;

  /**
   * The mosque's time zone (IANA name). It decides which day "today" is for
   * the daily challenge and its streaks.
   */
  @Column({ name: "time_zone", type: "varchar", length: 64, default: "Asia/Damascus" })
  timeZone!: string;

  /**
   * How the mosque scores exams; null keeps the defaults. Read it through
   * examRulesOf, which fills anything left out.
   */
  @Column({ name: "exam_rules", type: "jsonb", nullable: true })
  examRules!: Partial<ExamRules> | null;
}
