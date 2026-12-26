import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * milestone_rewards.deleted_at: deleting a milestone reward is now a soft
 * delete, so the student_milestones rows (claimed boxes) are no longer wiped
 * by the ON DELETE CASCADE.
 */
export class SoftDeleteMilestoneRewards1797284992417 implements MigrationInterface {
  name = "SoftDeleteMilestoneRewards1797284992417";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "milestone_rewards" ADD "deleted_at" TIMESTAMP`);
    await queryRunner.query(`CREATE INDEX "IDX_092c14a82345188444b1ea9ae7" ON "milestone_rewards" ("deleted_at") `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_092c14a82345188444b1ea9ae7"`);
    await queryRunner.query(`ALTER TABLE "milestone_rewards" DROP COLUMN IF EXISTS "deleted_at"`);
  }
}
