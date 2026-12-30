import { MigrationInterface, QueryRunner } from "typeorm";

/** English title and description for badges; the platform's own badges get theirs. */
export class AddAchievementEnglishText1798677435339 implements MigrationInterface {
  name = "AddAchievementEnglishText1798677435339";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "achievement" ADD "title_en" character varying(255)`);
    await queryRunner.query(`ALTER TABLE "achievement" ADD "description_en" text`);
    // The platform's own badges already in the database get their English text
    await queryRunner.query(`UPDATE "achievement" a SET "title_en" = v.t, "description_en" = v.d
            FROM (VALUES
             ('92222222-2222-4222-a222-222222222222'::uuid, 'Skilled Reader', 'Complete 50 Quran quests'),
             ('93333333-3333-4333-a333-333333333333'::uuid, 'Spark of Energy', 'Earn 1000 XP'),
             ('94444444-4444-4444-a444-444444444444'::uuid, 'Mosque Companion', 'Complete 30 prayer quests'),
             ('96666666-6666-4666-a666-666666666666'::uuid, 'Star of the Circle', 'Earn 5000 XP'),
             ('97777777-7777-4777-a777-777777777777'::uuid, 'A Juz'' Held', 'Memorize a whole juz'' and hold it until its stability reaches 85 or more'),
             ('98888888-8888-4888-a888-888888888888'::uuid, 'Four Weeks of Commitment', 'Keep your weekly commitment in full for four weeks, even if not in a row'),
             ('99999999-9999-4999-a999-999999999999'::uuid, 'Back Again', 'Come back to your circle after an absence: coming back is what matters most')) AS v(id, t, d)
           WHERE a."id" = v.id AND a."mosque_id" IS NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "achievement" DROP COLUMN IF EXISTS "description_en"`);
    await queryRunner.query(`ALTER TABLE "achievement" DROP COLUMN IF EXISTS "title_en"`);
  }
}
