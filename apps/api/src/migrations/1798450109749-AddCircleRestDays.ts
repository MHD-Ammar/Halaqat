import { MigrationInterface, QueryRunner } from "typeorm";

/** Rest days a teacher declares for a circle; they leave the weekly goal (ADR 0002). */
export class AddCircleRestDays1798450109749 implements MigrationInterface {
    name = 'AddCircleRestDays1798450109749'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`CREATE TABLE "circle_rest_day" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "circle_id" uuid NOT NULL, "mosque_id" uuid NOT NULL, "start_date" date NOT NULL, "end_date" date NOT NULL, "reason" character varying(100), "created_by_id" uuid, CONSTRAINT "PK_bc2ac8a9899edef056915d0e031" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_63c7ac8c6a59dd28f6cd5643d7" ON "circle_rest_day" ("deleted_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_9a23e87c568cb36e93c10193bd" ON "circle_rest_day" ("circle_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_33a119bff1f8aa0219b706f09b" ON "circle_rest_day" ("mosque_id") `);
        await queryRunner.query(`ALTER TABLE "circle_rest_day" ADD CONSTRAINT "FK_9a23e87c568cb36e93c10193bd2" FOREIGN KEY ("circle_id") REFERENCES "circle"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "circle_rest_day" ADD CONSTRAINT "FK_33a119bff1f8aa0219b706f09b9" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "circle_rest_day" ADD CONSTRAINT "FK_db8399c0ca6c9a6fa1ffe501e4e" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "circle_rest_day" DROP CONSTRAINT IF EXISTS "FK_db8399c0ca6c9a6fa1ffe501e4e"`);
        await queryRunner.query(`ALTER TABLE "circle_rest_day" DROP CONSTRAINT IF EXISTS "FK_33a119bff1f8aa0219b706f09b9"`);
        await queryRunner.query(`ALTER TABLE "circle_rest_day" DROP CONSTRAINT IF EXISTS "FK_9a23e87c568cb36e93c10193bd2"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_33a119bff1f8aa0219b706f09b"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_9a23e87c568cb36e93c10193bd"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_63c7ac8c6a59dd28f6cd5643d7"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "circle_rest_day"`);
    }

}
