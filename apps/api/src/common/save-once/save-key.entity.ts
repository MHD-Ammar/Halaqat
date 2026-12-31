import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

/**
 * A save made with a save key, kept for a day so the same save sent again
 * (when the first one's answer didn't arrive) gets the first answer instead
 * of being made twice. Keys belong to the account that sent them, and only
 * routes marked @SaveOnce() keep them.
 */
@Entity("save_key")
@Index(["ownerId", "key"], { unique: true })
export class SaveKey {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  /** The account (staff user or student) that sent the save */
  @Column({ type: "uuid" })
  ownerId!: string;

  @Column({ type: "varchar", length: 64 })
  key!: string;

  /** The save's method, address and body in short, so the key can't be used for another save */
  @Column({ type: "varchar", length: 64 })
  fingerprint!: string;

  /** When the save was made and answered; null while it is still being made */
  @Column({ type: "timestamptz", nullable: true })
  answeredAt!: Date | null;

  /** When a save ended on the server without an answer it could keep (it may or may not have been made) */
  @Column({ type: "timestamptz", nullable: true })
  endedUnansweredAt!: Date | null;

  /** The answer's body, given again to the same save (null for none) */
  @Column({ type: "jsonb", nullable: true })
  response!: object | null;

  @Index()
  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;
}
