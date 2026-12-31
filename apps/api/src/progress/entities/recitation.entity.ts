/**
 * Recitation Entity
 *
 * Records a student's Quran recitation during a session.
 * Tracks pages from Madinah Mushaf (1-604).
 */

import { RecitationType, RecitationQuality } from "@halaqat/types";
import { Entity, Column, ManyToOne, JoinColumn, Index } from "typeorm";

import { BaseEntity } from "../../common/entities/base.entity";
import { Surah } from "../../curriculum/entities/surah.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";
import { Session } from "../../sessions/entities/session.entity";
import { Student } from "../../students/entities/student.entity";

// Composite index for mosque-scoped, time-ordered reads. Leftmost prefix
// (mosque_id) also serves plain mosque filters and backs the FK.
@Index(["mosqueId", "createdAt"])
@Entity("recitation")
export class Recitation extends BaseEntity {
  /**
   * Type of recitation (new lesson or review)
   */
  @Column({
    type: "enum",
    enum: RecitationType,
  })
  type!: RecitationType;

  /**
   * Quality rating of the recitation
   */
  @Column({
    type: "enum",
    enum: RecitationQuality,
  })
  quality!: RecitationQuality;

  /**
   * Madinah Mushaf page number (1-604)
   */
  @Column({ name: "page_number", type: "int" })
  @Index()
  pageNumber!: number;

  /**
   * Number of mistakes made
   */
  @Column({ name: "mistakes_count", type: "int", default: 0 })
  mistakesCount!: number;

  /**
   * Optional notes from the teacher
   */
  @Column({ type: "text", nullable: true })
  notes!: string | null;

  /**
   * The student who recited
   */
  @ManyToOne(() => Student, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "student_id" })
  student!: Student;

  /**
   * Foreign key for the student
   */
  @Column({ name: "student_id", type: "uuid" })
  @Index()
  studentId!: string;

  /**
   * The session during which the recitation occurred
   */
  @ManyToOne(() => Session, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "session_id" })
  session!: Session;

  /**
   * Foreign key for the session
   */
  @Column({ name: "session_id", type: "uuid" })
  @Index()
  sessionId!: string;

  /**
   * Optional: The Surah being recited (metadata only)
   */
  @ManyToOne(() => Surah, { nullable: true })
  @JoinColumn({ name: "surah_id" })
  surah!: Surah | null;

  /**
   * Foreign key for the Surah (optional metadata)
   */
  @Column({ name: "surah_id", type: "int", nullable: true })
  surahId!: number | null;

  // ── Gamification XP ──────────────────────────────────────────

  /**
   * The amount of XP awarded for this specific recitation
   */
  @Column({ name: "xp_awarded", type: "int", default: 0 })
  xpAwarded!: number;

  /**
   * Whether the student has seen the XP their recitation earned (shown once, said openly)
   */
  @Column({ name: "reward_seen", type: "boolean", default: false })
  rewardSeen!: boolean;

  // ── Multi-tenancy ────────────────────────────────────────────

  /**
   * The mosque this recitation belongs to.
   * Denormalized from the owning student so mosque-scoped analytics can filter
   * on an indexed column directly instead of joining through student/session.
   */
  @ManyToOne(() => Mosque, { onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque;

  /**
   * Foreign key for the mosque (always populated).
   */
  @Column({ name: "mosque_id", type: "uuid" })
  mosqueId!: string;
}
