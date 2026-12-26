import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * student.streak_reset_at: when an admin resets the streaks, daily-challenge
 * submissions made before that time no longer count toward a streak.
 */
export class AddStudentStreakResetAt1797398619221 implements MigrationInterface {
    name = 'AddStudentStreakResetAt1797398619221'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`ALTER TABLE "student" ADD "streak_reset_at" TIMESTAMP`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "student" DROP COLUMN IF EXISTS "streak_reset_at"`);
    }

}
