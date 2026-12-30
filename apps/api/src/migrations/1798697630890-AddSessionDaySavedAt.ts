import { MigrationInterface, QueryRunner } from "typeorm";

/** When the teacher last saved each register on its own day (who was on their screen then). */
export class AddSessionDaySavedAt1798697630890 implements MigrationInterface {
  name = "AddSessionDaySavedAt1798697630890";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "session" ADD "day_saved_at" TIMESTAMP`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "session" DROP COLUMN IF EXISTS "day_saved_at"`);
  }
}
