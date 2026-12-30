import { MigrationInterface, QueryRunner } from "typeorm";

export class DropLeagueRelegationSlots1798666570023 implements MigrationInterface {
  name = "DropLeagueRelegationSlots1798666570023";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "league_tier" DROP COLUMN "relegation_slots"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "league_tier" ADD IF NOT EXISTS "relegation_slots" integer NOT NULL DEFAULT '5'`);
    // The lowest league had none, as the platform defaults set it
    await queryRunner.query(`UPDATE "league_tier" SET "relegation_slots" = 0 WHERE "rank" = 1`);
  }
}
