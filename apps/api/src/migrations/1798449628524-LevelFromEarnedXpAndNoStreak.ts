import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * ADR 0002: the level comes from everything a student earned (earned_xp), and
 * total_xp stays the store balance. The daily streak and its shields are gone.
 * earned_xp starts as the balance plus what was spent in the store; a
 * cancelled purchase was already refunded, so it isn't added.
 */
export class LevelFromEarnedXpAndNoStreak1798449628524 implements MigrationInterface {
    name = 'LevelFromEarnedXpAndNoStreak1798449628524'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`ALTER TABLE "student" DROP COLUMN "current_streak"`);
        await queryRunner.query(`ALTER TABLE "student" DROP COLUMN "max_streak"`);
        await queryRunner.query(`ALTER TABLE "student" DROP COLUMN "streak_shields"`);
        await queryRunner.query(`ALTER TABLE "student" DROP COLUMN "last_shield_used_at"`);
        await queryRunner.query(`ALTER TABLE "student" DROP COLUMN "streak_reset_at"`);
        await queryRunner.query(`ALTER TABLE "student" ADD "earned_xp" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`
            UPDATE "student" s SET "earned_xp" = s."total_xp" + coalesce((
                SELECT sum(p."xp_spent") FROM "store_purchase" p
                WHERE p."student_id" = s."id" AND p."fulfillment_status" IS DISTINCT FROM 'cancelled'
            ), 0)`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "student" DROP COLUMN IF EXISTS "earned_xp"`);
        await queryRunner.query(`ALTER TABLE "student" ADD COLUMN IF NOT EXISTS "streak_reset_at" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "student" ADD COLUMN IF NOT EXISTS "last_shield_used_at" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "student" ADD COLUMN IF NOT EXISTS "streak_shields" integer NOT NULL DEFAULT '1'`);
        await queryRunner.query(`ALTER TABLE "student" ADD COLUMN IF NOT EXISTS "max_streak" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "student" ADD COLUMN IF NOT EXISTS "current_streak" integer NOT NULL DEFAULT '0'`);
    }

}
