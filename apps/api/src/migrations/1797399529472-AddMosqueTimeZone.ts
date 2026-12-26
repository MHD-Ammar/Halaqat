import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * mosque.time_zone: the daily challenge counts days in the mosque's time
 * zone (Syria for every mosque so far).
 */
export class AddMosqueTimeZone1797399529472 implements MigrationInterface {
    name = 'AddMosqueTimeZone1797399529472'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`ALTER TABLE "mosque" ADD "time_zone" character varying(64) NOT NULL DEFAULT 'Asia/Damascus'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "mosque" DROP COLUMN IF EXISTS "time_zone"`);
    }

}
