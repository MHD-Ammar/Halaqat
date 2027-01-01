import { MigrationInterface, QueryRunner } from "typeorm";

export class AddStudentReminders1798793451156 implements MigrationInterface {
  name = "AddStudentReminders1798793451156";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "student" ADD "reminder_time" character varying(5)`);
    await queryRunner.query(`ALTER TABLE "student" ADD "reminded_on" date`);
    await queryRunner.query(`ALTER TABLE "student" ADD "reminder_set_at" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "push_subscription" ADD "locale" character varying(2) NOT NULL DEFAULT 'ar'`);
    await queryRunner.query(`ALTER TABLE "push_subscription" ADD "server_key" character varying(100)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "push_subscription" DROP COLUMN IF EXISTS "server_key"`);
    await queryRunner.query(`ALTER TABLE "push_subscription" DROP COLUMN IF EXISTS "locale"`);
    await queryRunner.query(`ALTER TABLE "student" DROP COLUMN IF EXISTS "reminder_set_at"`);
    await queryRunner.query(`ALTER TABLE "student" DROP COLUMN IF EXISTS "reminded_on"`);
    await queryRunner.query(`ALTER TABLE "student" DROP COLUMN IF EXISTS "reminder_time"`);
  }
}
