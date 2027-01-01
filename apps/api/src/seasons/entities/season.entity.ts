/**
 * A season of the mosque (ADR 0003): 8 Saturday weeks with a name and a
 * story, during which the league starts again. Event table: always one mosque.
 */

import { Column, Entity, Index, JoinColumn, ManyToOne } from "typeorm";

import { BaseEntity } from "../../common/entities/base.entity";
import { Mosque } from "../../mosques/entities/mosque.entity";
import { User } from "../../users/entities/user.entity";

@Entity("season")
export class Season extends BaseEntity {
  @ManyToOne(() => Mosque, { onDelete: "CASCADE" })
  @JoinColumn({ name: "mosque_id" })
  mosque!: Mosque;

  @Index()
  @Column({ name: "mosque_id", type: "uuid" })
  mosqueId!: string;

  /** The season's name, in the staff's words */
  @Column({ type: "varchar", length: 80 })
  name!: string;

  /** A few lines that tell the season's story, in the staff's words */
  @Column({ type: "varchar", length: 500, nullable: true })
  story!: string | null;

  /** The Saturday it starts (the mosque's date) */
  @Column({ name: "starts_on", type: "date" })
  startsOn!: string;

  /** The Friday it ends, 8 weeks later */
  @Column({ name: "ends_on", type: "date" })
  endsOn!: string;

  @ManyToOne(() => User, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "created_by_id" })
  createdBy!: User | null;

  @Column({ name: "created_by_id", type: "uuid", nullable: true })
  createdById!: string | null;
}
