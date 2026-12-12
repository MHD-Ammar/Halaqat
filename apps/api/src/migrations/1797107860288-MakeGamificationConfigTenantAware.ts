import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * P0-3: makes gamification config tenant-aware.
 *
 * Adds a nullable `mosque_id` to quest, milestone_rewards and achievement.
 * null = platform default (visible to every mosque); set = that mosque only.
 * Purely additive: existing rows stay platform defaults. Circle-scoped quests
 * get their mosque in the follow-up BackfillQuestMosqueFromCircle migration.
 */
export class MakeGamificationConfigTenantAware1797107860288 implements MigrationInterface {
    name = 'MakeGamificationConfigTenantAware1797107860288'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`ALTER TABLE "quest" ADD "mosque_id" uuid`);
        await queryRunner.query(`ALTER TABLE "milestone_rewards" ADD "mosque_id" uuid`);
        await queryRunner.query(`ALTER TABLE "achievement" ADD "mosque_id" uuid`);
        await queryRunner.query(`CREATE INDEX "IDX_949999372dbd7c075a83ae83af" ON "quest" ("mosque_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_893366e156fb997e25a6dcc887" ON "milestone_rewards" ("mosque_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_483d908408c13bfc3ae6f94005" ON "achievement" ("mosque_id") `);
        await queryRunner.query(`ALTER TABLE "quest" ADD CONSTRAINT "FK_949999372dbd7c075a83ae83afc" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "milestone_rewards" ADD CONSTRAINT "FK_893366e156fb997e25a6dcc8872" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "achievement" ADD CONSTRAINT "FK_483d908408c13bfc3ae6f94005e" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "achievement" DROP CONSTRAINT IF EXISTS "FK_483d908408c13bfc3ae6f94005e"`);
        await queryRunner.query(`ALTER TABLE "milestone_rewards" DROP CONSTRAINT IF EXISTS "FK_893366e156fb997e25a6dcc8872"`);
        await queryRunner.query(`ALTER TABLE "quest" DROP CONSTRAINT IF EXISTS "FK_949999372dbd7c075a83ae83afc"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_483d908408c13bfc3ae6f94005"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_893366e156fb997e25a6dcc887"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_949999372dbd7c075a83ae83af"`);
        await queryRunner.query(`ALTER TABLE "achievement" DROP COLUMN IF EXISTS "mosque_id"`);
        await queryRunner.query(`ALTER TABLE "milestone_rewards" DROP COLUMN IF EXISTS "mosque_id"`);
        await queryRunner.query(`ALTER TABLE "quest" DROP COLUMN IF EXISTS "mosque_id"`);
    }

}
