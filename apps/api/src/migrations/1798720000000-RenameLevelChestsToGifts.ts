import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * The platform's level rewards were named as boxes ("صندوق ..."); they are
 * gifts that show what they hold (reference study, part 3: no luck, no
 * surprise boxes). Renames the platform rows that still carry the old name,
 * and gives the platform rows their English name where they have none; a
 * mosque's own rewards, and a platform row someone renamed, are left as they are.
 * A platform row is found by its fixed id, or by its level and old name: a
 * database seeded before the ids were fixed holds the same rows with other ids.
 */
const NAMES: ReadonlyArray<[id: string, level: number, from: string, to: string, english: string]> = [
  ["91111111-1111-4111-a111-111111111111", 2, "صندوق المبتدئين", "هدية المبتدئين", "Starter gift"],
  ["92222222-2222-4222-a222-222222222222", 5, "صندوق المثابر", "هدية المثابر", "Steady gift"],
  ["93333333-3333-4333-a333-333333333333", 10, "الصندوق الفضي", "الهدية الفضية", "Silver gift"],
  ["94444444-4444-4444-a444-444444444444", 15, "الصندوق الذهبي", "الهدية الذهبية", "Gold gift"],
  ["95555555-5555-4555-a555-555555555555", 20, "صندوق الحافظ", "هدية الحافظ", "Hafiz gift"],
];

export class RenameLevelChestsToGifts1798720000000 implements MigrationInterface {
  name = "RenameLevelChestsToGifts1798720000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    for (const [id, level, from, to, english] of NAMES) {
      await queryRunner.query(
        `UPDATE "milestone_rewards" SET "title" = $4
          WHERE ("id" = $1 OR "target_level" = $2) AND "mosque_id" IS NULL AND "title" = $3`,
        [id, level, from, to],
      );
      await queryRunner.query(
        `UPDATE "milestone_rewards" SET "title_en" = $4
          WHERE ("id" = $1 OR "target_level" = $2) AND "mosque_id" IS NULL AND "title" = $3 AND "title_en" IS NULL`,
        [id, level, to, english],
      );
    }
  }

  // (going back renames every platform row that holds a new name: the new names are new with this
  // migration, so none held one before it)
  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [id, level, from, to, english] of NAMES) {
      await queryRunner.query(
        `UPDATE "milestone_rewards" SET "title" = $3, "title_en" = NULLIF("title_en", $5)
          WHERE ("id" = $1 OR "target_level" = $2) AND "mosque_id" IS NULL AND "title" = $4`,
        [id, level, from, to, english],
      );
    }
  }
}
