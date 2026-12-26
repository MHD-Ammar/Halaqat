import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Data cleanup: shields are no longer sold (rest days are declared by the
 * teacher, reference study of Dec 26). Shield items leave every store as a
 * soft delete, so purchases made earlier keep their item.
 */
export class RetireStreakShieldItems1798270900000 implements MigrationInterface {
    name = 'RetireStreakShieldItems1798270900000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(
            `UPDATE "store_item" SET is_active = false, deleted_at = now() WHERE type = 'STREAK_SHIELD' AND deleted_at IS NULL`,
        );
    }

    public async down(): Promise<void> {
        // Which items were in the stores is not kept, and shields are not sold any more.
    }

}
