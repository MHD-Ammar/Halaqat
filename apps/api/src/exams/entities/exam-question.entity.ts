/**
 * ExamQuestion Entity
 *
 * Represents a single question within an exam.
 * Questions can be either CURRENT_PART (testing new material) or CUMULATIVE (reviewing previous parts).
 * Tracks mistakes and calculates achieved score based on the grading formula.
 */

import { ExamQuestionType, MistakeCounts } from "@halaqat/types";
import { Exclude } from "class-transformer";
import { Entity, Column, ManyToOne, JoinColumn, Index } from "typeorm";

import { Exam } from "./exam.entity";
import { BaseEntity } from "../../common/entities/base.entity";

@Entity("exam_question")
export class ExamQuestion extends BaseEntity {
  /**
   * The exam this question belongs to
   * Relationship: Many Questions -> One Exam
   */
  @Exclude()
  @ManyToOne(() => Exam, (exam) => exam.questions, {
    onDelete: "CASCADE",
  })
  @JoinColumn({ name: "exam_id" })
  exam!: Exam;

  /**
   * Foreign key for the exam
   */
  @Column({ name: "exam_id", type: "uuid" })
  @Index()
  examId!: string;

  /**
   * Type of question (CURRENT_PART or CUMULATIVE)
   */
  @Column({
    type: "enum",
    enum: ExamQuestionType,
  })
  type!: ExamQuestionType;

  /**
   * Specific Juz number this question belongs to (mostly for cumulative)
   */
  @Column({ name: "question_juz_number", type: "int", nullable: true })
  questionJuzNumber!: number | null;

  /**
   * Optional question text (e.g., "Surah Al-Maida Verse 5")
   */
  @Column({ name: "question_text", type: "text", nullable: true })
  questionText!: string | null;

  /**
   * Number of mistakes made on this question
   */
  @Column({ name: "mistakes_count", type: "int", default: 0 })
  mistakesCount!: number;

  /**
   * Maximum possible score (weight) for this question
   */
  @Column({ name: "max_score", type: "int" })
  maxScore!: number;

  /**
   * The question's 100 less its own mistakes, by the mosque's exam rules
   * (exam-rules.ts); worked out on the server
   */
  @Column({ name: "achieved_score", type: "float", default: 0 })
  achievedScore!: number;

  /** The pages the question covered, when it was asked on the mushaf */
  @Column({ name: "from_page", type: "smallint", nullable: true })
  fromPage!: number | null;

  @Column({ name: "to_page", type: "smallint", nullable: true })
  toPage!: number | null;

  /** Mistakes by type (memorization, tashkeel, tajweed) */
  @Column({ type: "jsonb", nullable: true })
  mistakes!: MistakeCounts | null;
}
