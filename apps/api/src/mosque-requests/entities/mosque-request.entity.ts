/**
 * Mosque Request Entity
 *
 * A mosque asking to join from the web, with its first admin. The platform
 * owner approves it (which makes the mosque and the admin) or rejects it.
 * The admin's password is kept hashed only until the request is decided.
 */

import { Column, Entity, Index } from "typeorm";

import { BaseEntity } from "../../common/entities/base.entity";

export enum MosqueRequestStatus {
  PENDING = "pending",
  APPROVED = "approved",
  REJECTED = "rejected",
}

@Entity("mosque_request")
export class MosqueRequest extends BaseEntity {
  @Column({ name: "mosque_name", type: "varchar", length: 100 })
  mosqueName!: string;

  @Column({ type: "varchar", length: 100, nullable: true })
  city!: string | null;

  @Column({ name: "admin_name", type: "varchar", length: 100 })
  adminName!: string;

  /** Normalized (lower case), like user emails; one waiting request per email */
  @Index()
  @Index({ unique: true, where: "status = 'pending'" })
  @Column({ type: "varchar", length: 255 })
  email!: string;

  @Column({ name: "phone_number", type: "varchar", length: 20 })
  phoneNumber!: string;

  /** Cleared once the request is decided */
  @Column({ name: "password_hash", type: "varchar", nullable: true, select: false })
  passwordHash!: string | null;

  @Column({ type: "varchar", length: 500, nullable: true })
  note!: string | null;

  @Column({ type: "enum", enum: MosqueRequestStatus, default: MosqueRequestStatus.PENDING })
  status!: MosqueRequestStatus;

  @Column({ name: "decided_at", type: "timestamptz", nullable: true })
  decidedAt!: Date | null;

  /** The mosque made when the request was approved */
  @Column({ name: "mosque_id", type: "uuid", nullable: true })
  mosqueId!: string | null;
}
