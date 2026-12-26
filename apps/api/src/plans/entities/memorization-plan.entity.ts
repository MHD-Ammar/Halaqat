/**
 * Memorization Plan Entity
 *
 * One plan per student: where memorization starts, which way it goes through
 * the mushaf (forward from al-Fatiha, or backward from an-Nas, as many
 * circles start with Juz' Amma), how much is new each study day, how many
 * pages are reviewed, and on which days. The next lesson and the review that
 * is due are worked out from the student's recitations (plan-schedule.ts).
 */

import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";

import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";
import { Student } from "../../students/entities/student.entity";

export enum PlanDirection {
  FORWARD = "forward",
  BACKWARD = "backward",
}

/** numeric columns come back as strings from Postgres */
const numeric = {
  to: (value: number) => value,
  from: (value: string | null) => (value === null ? null : Number(value)),
};

@Entity("memorization_plan")
export class MemorizationPlan extends BaseEntity {
  @ManyToOne(() => Student, { onDelete: "CASCADE" })
  @JoinColumn({ name: "student_id" })
  student!: Student;

  /** One live plan per student */
  @Index({ unique: true, where: "deleted_at IS NULL" })
  @Column({ name: "student_id", type: "uuid" })
  studentId!: string;

  @ManyToOne(() => Mosque, { onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque;

  @Index()
  @Column({ name: "mosque_id", type: "uuid" })
  mosqueId!: string;

  /** 1 for a student's first plan, then one more each time it changes */
  @Column({ type: "smallint", default: 1 })
  version!: number;

  @Column({ type: "enum", enum: PlanDirection, default: PlanDirection.BACKWARD })
  direction!: PlanDirection;

  /** The mushaf page (1 to 604) memorization starts from */
  @Column({ name: "start_page", type: "smallint" })
  startPage!: number;

  /** The page the plan aims to reach, or none for the whole mushaf */
  @Column({ name: "target_page", type: "smallint", nullable: true })
  targetPage!: number | null;

  /** New pages each study day: half a page, or 1 to 5 pages */
  @Column({ name: "new_pages", type: "numeric", precision: 3, scale: 1, default: 1, transformer: numeric })
  newPages!: number;

  /** Pages reviewed each study day */
  @Column({ name: "review_pages", type: "smallint", default: 2 })
  reviewPages!: number;

  /** Study days, 0 = Sunday to 6 = Saturday */
  @Column({ name: "study_days", type: "smallint", array: true, default: () => "'{6,0,1,2,3,4}'" })
  studyDays!: number[];
}
