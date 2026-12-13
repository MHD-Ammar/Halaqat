import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * mosque.defaults_applied_at: when the mosque got its starter defaults.
 * Existing mosques start as NULL and get them at the next app start
 * (MosqueDefaultsService), without touching a store or campaigns they set up.
 */
export class AddMosqueDefaultsAppliedAt1797196465231 implements MigrationInterface {
  name = "AddMosqueDefaultsAppliedAt1797196465231";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`ALTER TABLE "mosque" ADD "defaults_applied_at" TIMESTAMP WITH TIME ZONE`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "mosque" DROP COLUMN IF EXISTS "defaults_applied_at"`);
  }
}
