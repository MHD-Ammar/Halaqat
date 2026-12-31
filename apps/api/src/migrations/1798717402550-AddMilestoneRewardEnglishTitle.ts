import { MigrationInterface, QueryRunner } from "typeorm";

/** An English name for level gifts; the platform's own get theirs (see RenameLevelChestsToGifts). */
export class AddMilestoneRewardEnglishTitle1798717402550 implements MigrationInterface {
  name = "AddMilestoneRewardEnglishTitle1798717402550";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "milestone_rewards" ADD "title_en" character varying(255)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "milestone_rewards" DROP COLUMN IF EXISTS "title_en"`);
  }
}
