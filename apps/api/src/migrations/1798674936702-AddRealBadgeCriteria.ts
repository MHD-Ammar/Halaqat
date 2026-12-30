import { MigrationInterface, QueryRunner } from "typeorm";

/** Badges for real achievements: a juz held firmly, weeks of commitment kept, coming back. */
export class AddRealBadgeCriteria1798674936702 implements MigrationInterface {
  name = "AddRealBadgeCriteria1798674936702";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(
      `ALTER TYPE "public"."achievement_criteria_type_enum" RENAME TO "achievement_criteria_type_enum_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."achievement_criteria_type_enum" AS ENUM('TOTAL_QUESTS_CATEGORY', 'STREAK_DAYS', 'TOTAL_XP', 'JUZ_HELD', 'COMMITMENT_WEEKS', 'COMEBACKS')`,
    );
    await queryRunner.query(
      `ALTER TABLE "achievement" ALTER COLUMN "criteria_type" TYPE "public"."achievement_criteria_type_enum" USING "criteria_type"::"text"::"public"."achievement_criteria_type_enum"`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."achievement_criteria_type_enum_old"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // The old type has no place for the real-achievement badges
    await queryRunner.query(
      `DELETE FROM "achievement" WHERE "criteria_type" IN ('JUZ_HELD', 'COMMITMENT_WEEKS', 'COMEBACKS')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."achievement_criteria_type_enum_old" AS ENUM('TOTAL_QUESTS_CATEGORY', 'STREAK_DAYS', 'TOTAL_XP')`,
    );
    await queryRunner.query(
      `ALTER TABLE "achievement" ALTER COLUMN "criteria_type" TYPE "public"."achievement_criteria_type_enum_old" USING "criteria_type"::"text"::"public"."achievement_criteria_type_enum_old"`,
    );
    await queryRunner.query(`DROP TYPE IF EXISTS "public"."achievement_criteria_type_enum"`);
    await queryRunner.query(
      `ALTER TYPE "public"."achievement_criteria_type_enum_old" RENAME TO "achievement_criteria_type_enum"`,
    );
  }
}
