import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Every mosque now runs its own campaigns (campaign.mosque_id NOT NULL),
 * with at most one active campaign per mosque.
 *
 * Existing campaigns go to the mosque that has most of their submissions, or
 * to the oldest mosque when they have none. Submissions from any other mosque
 * no longer match their campaign's mosque and are deleted, and so are
 * campaigns left without a mosque (a database with no mosque). The owner
 * confirmed there is no data to keep, so nothing is copied.
 */
export class MakeCampaignsPerMosque1797196138531 implements MigrationInterface {
  name = "MakeCampaignsPerMosque1797196138531";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "campaign" ADD "mosque_id" uuid`);
    await queryRunner.query(`
      UPDATE "campaign" c SET "mosque_id" = COALESCE(
        (SELECT s."mosque_id" FROM "daily_submission" s WHERE s."campaign_id" = c."id"
          GROUP BY s."mosque_id" ORDER BY count(*) DESC, s."mosque_id" LIMIT 1),
        (SELECT m."id" FROM "mosque" m ORDER BY m."created_at", m."id" LIMIT 1)
      )
    `);
    await queryRunner.query(`
      DELETE FROM "daily_submission" s USING "campaign" c
      WHERE s."campaign_id" = c."id" AND s."mosque_id" IS DISTINCT FROM c."mosque_id"
    `);
    await queryRunner.query(`DELETE FROM "campaign" WHERE "mosque_id" IS NULL`);
    // Keep only the newest active campaign of each mosque.
    await queryRunner.query(`
      UPDATE "campaign" c SET "is_active" = false
      WHERE c."is_active" AND c."deleted_at" IS NULL AND EXISTS (
        SELECT 1 FROM "campaign" o
        WHERE o."mosque_id" = c."mosque_id" AND o."is_active" AND o."deleted_at" IS NULL
          AND (o."created_at", o."id") > (c."created_at", c."id")
      )
    `);
    await queryRunner.query(`ALTER TABLE "campaign" ALTER COLUMN "mosque_id" SET NOT NULL`);
    await queryRunner.query(`CREATE INDEX "IDX_7cbe46962c8f900b16f65b6485" ON "campaign" ("mosque_id") `);
    await queryRunner.query(`CREATE UNIQUE INDEX "IDX_4267738abff9b02e97e860a84f" ON "campaign" ("mosque_id") WHERE is_active = true AND deleted_at IS NULL`);
    await queryRunner.query(`ALTER TABLE "campaign" ADD CONSTRAINT "FK_7cbe46962c8f900b16f65b64854" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "campaign" DROP CONSTRAINT IF EXISTS "FK_7cbe46962c8f900b16f65b64854"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_4267738abff9b02e97e860a84f"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_7cbe46962c8f900b16f65b6485"`);
    await queryRunner.query(`ALTER TABLE "campaign" DROP COLUMN IF EXISTS "mosque_id"`);
  }
}
