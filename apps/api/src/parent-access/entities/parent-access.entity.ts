/**
 * Parent Access Entity
 *
 * A parent's way in to their child's weekly report: a secret link and a
 * 6-digit code (kept only as a hash). One live link per student; a new link
 * closes the old one (soft delete), so a lost card can be replaced. The
 * teacher's note for the parents is kept here too.
 */

import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";

import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";
import { Student } from "../../students/entities/student.entity";

@Entity("parent_access")
export class ParentAccess extends BaseEntity {
  @ManyToOne(() => Student, { onDelete: "CASCADE" })
  @JoinColumn({ name: "student_id" })
  student!: Student;

  /** One live link per student */
  @Index({ unique: true, where: "deleted_at IS NULL" })
  @Column({ name: "student_id", type: "uuid" })
  studentId!: string;

  @ManyToOne(() => Mosque, { onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque;

  @Index()
  @Column({ name: "mosque_id", type: "uuid" })
  mosqueId!: string;

  /** The secret in the link (useless without the code) */
  @Index({ unique: true })
  @Column({ type: "varchar", length: 64 })
  token!: string;

  @Column({ name: "code_hash", type: "varchar", length: 100, select: false })
  codeHash!: string;

  /** Wrong codes in a row; every few lock the link for a while */
  @Column({ name: "wrong_codes", type: "smallint", default: 0 })
  wrongCodes!: number;

  @Column({ name: "locked_until", type: "timestamptz", nullable: true })
  lockedUntil!: Date | null;

  /** The teacher's note for the parents, shown on the report */
  @Column({ name: "teacher_note", type: "varchar", length: 500, nullable: true })
  teacherNote!: string | null;

  @Column({ name: "note_updated_at", type: "timestamptz", nullable: true })
  noteUpdatedAt!: Date | null;
}
