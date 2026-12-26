/**
 * Page Memory Entity
 *
 * How well a student holds one page of the mushaf: the state of the spaced
 * repetition model after replaying every recitation of that page in order
 * (page-memory-rules.ts). It is a computed result, not a record: it is
 * replaced whenever the page's recitations change, and the whole table can be
 * rebuilt from the recitations at any time (`pnpm memory:rebuild`).
 */

import { Column, Entity, Index, JoinColumn, ManyToOne, PrimaryColumn, UpdateDateColumn } from "typeorm";

import { Mosque } from "../../mosques/entities/mosque.entity";
import { Student } from "../../students/entities/student.entity";

@Entity("page_memory")
@Index(["mosqueId"])
export class PageMemory {
  @PrimaryColumn({ name: "student_id", type: "uuid" })
  studentId!: string;

  @PrimaryColumn({ type: "smallint" })
  page!: number;

  @ManyToOne(() => Student, { onDelete: "CASCADE" })
  @JoinColumn({ name: "student_id" })
  student?: Student;

  @Column({ name: "mosque_id", type: "uuid" })
  mosqueId!: string;

  @ManyToOne(() => Mosque, { onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque?: Mosque;

  /** Days until recall falls to 90% */
  @Column({ type: "double precision" })
  stability!: number;

  @Column({ type: "double precision" })
  difficulty!: number;

  /** The model's card state (new, learning, review, relearning) */
  @Column({ type: "smallint" })
  state!: number;

  @Column({ type: "int" })
  reps!: number;

  @Column({ type: "int" })
  lapses!: number;

  @Column({ name: "last_review", type: "timestamptz" })
  lastReview!: Date;

  /** Recited at least once well enough to count as memorized */
  @Column({ type: "boolean" })
  learned!: boolean;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt!: Date;
}
