/**
 * A student's review at home on one day: the pages they say they reviewed.
 * One row a day; it gives small activity points and never changes stability
 * (home-review-rules.ts). Event table: always one mosque.
 */

import { Column, Entity, Index, JoinColumn, ManyToOne, Unique } from "typeorm";

import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";
import { Student } from "../../students/entities/student.entity";

@Entity("home_review")
@Unique(["studentId", "day"])
export class HomeReview extends BaseEntity {
  @ManyToOne(() => Student, { onDelete: "CASCADE" })
  @JoinColumn({ name: "student_id" })
  student!: Student;

  @Column({ name: "student_id", type: "uuid" })
  studentId!: string;

  @ManyToOne(() => Mosque, { onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque;

  @Index()
  @Column({ name: "mosque_id", type: "uuid" })
  mosqueId!: string;

  /** The mosque's date of the review */
  @Column({ type: "date" })
  day!: string;

  /** The pages the student reviewed, in mushaf order */
  @Column({ type: "smallint", array: true })
  pages!: number[];
}
