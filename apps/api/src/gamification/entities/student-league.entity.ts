import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from "typeorm";

import { LeagueTier } from "./league-tier.entity";
import { Student } from "../../students/entities/student.entity";

@Entity("student_league")
@Unique(["studentId", "weekStart"])
// The settlement looks for weeks still open
@Index(["mosqueId", "weekStart"], { where: "result IS NULL" })
export class StudentLeague {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ name: "student_id", type: "uuid" })
  @Index()
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: "CASCADE" })
  @JoinColumn({ name: "student_id" })
  student!: Student;

  @Column({ name: "tier_id", type: "int" })
  tierId!: number;

  @ManyToOne(() => LeagueTier, { onDelete: "CASCADE" })
  @JoinColumn({ name: "tier_id" })
  tier!: LeagueTier;

  /** ISO date string for the week start (the Saturday, in the mosque's time zone) */
  @Column({ name: "week_start", type: "date" })
  @Index()
  weekStart!: string;

  /** The week's league points as settled; the live table counts them from the recitations (LeagueService.weekPoints) */
  @Column({ name: "weekly_xp", type: "int", default: 0 })
  weeklyXp!: number;

  /** Final rank at end of week (null if week is still active) */
  @Column({ name: "final_rank", type: "int", nullable: true })
  finalRank!: number | null;

  /** The week's result: 'promoted' or 'stayed' ('relegated' only in weeks before nobody moved down) */
  @Column({ type: "varchar", nullable: true })
  result!: "promoted" | "relegated" | "stayed" | null;

  /** Timestamp when this result was acknowledged by the student */
  @Column({ name: "result_seen_at", type: "timestamp", nullable: true })
  resultSeenAt!: Date | null;

  @Column({ name: "mosque_id", type: "uuid" })
  @Index()
  mosqueId!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
