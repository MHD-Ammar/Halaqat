import { MigrationInterface, QueryRunner } from "typeorm";

/** The daily login bonus is gone: no XP for only opening the app (reference study, Dec 26). */

export class DropDailyLoginBonus1798270802357 implements MigrationInterface {
    name = 'DropDailyLoginBonus1798270802357'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`ALTER TABLE "student" DROP COLUMN "last_login_bonus_at"`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "student" ADD COLUMN IF NOT EXISTS "last_login_bonus_at" TIMESTAMP`);
    }

}
