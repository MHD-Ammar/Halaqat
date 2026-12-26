import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";

import { MilestoneReward } from "./milestone-reward.entity";
import { Student } from "../../students/entities/student.entity";

@Entity("student_milestones")
@Index(["studentId", "milestoneId"], { unique: true })
export class StudentMilestone {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "uuid" })
  studentId!: string;

  @ManyToOne(() => Student, { onDelete: "CASCADE" })
  @JoinColumn({ name: "student_id" })
  student!: Student;

  @Column({ type: "uuid" })
  @Index()
  milestoneId!: string;

  @ManyToOne(() => MilestoneReward, { onDelete: "CASCADE" })
  @JoinColumn({ name: "milestone_id" })
  milestone!: MilestoneReward;

  @Column({ type: "boolean", default: false })
  isClaimed!: boolean;

  @Column({ type: "timestamp", nullable: true })
  unlockedAt!: Date | null;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
