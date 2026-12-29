import { MigrationInterface, QueryRunner } from "typeorm";

/** The mosque's recall aim for due review (90% by default). */
export class AddMosqueRecallAim1798514183772 implements MigrationInterface {
  name = "AddMosqueRecallAim1798514183772";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "mosque" ADD "recall_aim" smallint NOT NULL DEFAULT '90'`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "mosque" DROP COLUMN IF EXISTS "recall_aim"`);
  }
}
