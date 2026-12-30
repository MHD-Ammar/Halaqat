import { MigrationInterface, QueryRunner } from "typeorm";

export class AddOpenLeagueWeekIndex1798667726793 implements MigrationInterface {
  name = "AddOpenLeagueWeekIndex1798667726793";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(
      `CREATE INDEX "IDX_ba2b5f91a14dcdf93567d2cb14" ON "student_league" ("mosque_id", "week_start") WHERE result IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_ba2b5f91a14dcdf93567d2cb14"`);
  }
}
