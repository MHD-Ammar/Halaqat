import { Entity, Column, Index, JoinColumn, ManyToOne, OneToMany } from "typeorm";

import { DailySubmission } from "./daily-submission.entity";
import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";

@Entity("campaign")
// At most one active campaign per mosque.
@Index(["mosqueId"], { unique: true, where: "is_active = true AND deleted_at IS NULL" })
export class Campaign extends BaseEntity {
  /**
   * The mosque that owns this campaign. Every mosque runs its own campaigns.
   */
  @ManyToOne(() => Mosque, { onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque;

  @Column({ name: "mosque_id", type: "uuid" })
  @Index()
  mosqueId!: string;

  /**
   * Arabic/English title of the campaign
   */
  @Column({ type: "varchar", length: 255 })
  title!: string;

  /**
   * When the campaign starts
   */
  @Column({ name: "start_date", type: "date" })
  @Index()
  startDate!: string;

  /**
   * When the campaign ends
   */
  @Column({ name: "end_date", type: "date" })
  @Index()
  endDate!: string;

  /**
   * Is this the mosque's currently active campaign?
   * Used for the student portal and the staff daily form
   */
  @Column({ name: "is_active", type: "boolean", default: false })
  @Index()
  isActive!: boolean;

  /**
   * Form configuration for Dynamic Campaign Engine
   * Stored as JSONB containing the array of questions
   */
  @Column({ name: "form_config", type: "jsonb" })
  formConfig!: Record<string, any>;

  /**
   * Submissions attached to this campaign
   */
  @OneToMany(() => DailySubmission, (submission) => submission.campaign)
  submissions!: DailySubmission[];
}
