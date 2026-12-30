import { MigrationInterface, QueryRunner } from "typeorm";

/** Which attendance rows the teacher saved (for badges, which are never taken back). */
export class AddAttendanceRecordedAt1798693020991 implements MigrationInterface {
  name = "AddAttendanceRecordedAt1798693020991";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "attendance" ADD "recorded_at" TIMESTAMP`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "attendance" DROP COLUMN IF EXISTS "recorded_at"`);
  }
}
