import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Data cleanup: the streak is out of the app for now
 * (docs/adr/0001-simplify-gamification.md), so streak shield store items are
 * switched off and students can't spend XP on them. An admin can switch an
 * item back on when the streak returns.
 */
export class PauseStreakShieldItems1798120100000 implements MigrationInterface {
    name = 'PauseStreakShieldItems1798120100000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(
            `UPDATE "store_item" SET is_active = false WHERE type = 'STREAK_SHIELD' AND is_active AND deleted_at IS NULL`,
        );
    }

    public async down(): Promise<void> {
        // Which items were on before is not kept; an admin switches them back on.
    }

}
