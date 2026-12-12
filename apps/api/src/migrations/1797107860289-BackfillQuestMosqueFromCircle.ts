import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Follow-up to MakeGamificationConfigTenantAware.
 *
 * Circle-scoped quests (created by teachers) belong to their circle's mosque.
 * Left as mosque_id NULL they would read as platform defaults and show up in
 * every mosque's admin quest list. circle.mosque_id is NOT NULL, so every
 * circle quest gets a mosque. Global quests (circle_id IS NULL) stay platform
 * defaults.
 */
export class BackfillQuestMosqueFromCircle1797107860289 implements MigrationInterface {
  name = "BackfillQuestMosqueFromCircle1797107860289";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`
      UPDATE "quest" q
      SET "mosque_id" = c."mosque_id"
      FROM "circle" c
      WHERE q."circle_id" = c."id"
        AND q."mosque_id" IS NULL
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Data-only backfill. Undoing it would turn circle quests back into
    // platform defaults, so down() is a no-op; the schema migration's down()
    // drops the column.
  }
}
