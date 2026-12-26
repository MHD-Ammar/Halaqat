import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMemorizationPlans1798265274648 implements MigrationInterface {
    name = 'AddMemorizationPlans1798265274648'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`CREATE TYPE "public"."memorization_plan_direction_enum" AS ENUM('forward', 'backward')`);
        await queryRunner.query(`CREATE TABLE "memorization_plan" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "student_id" uuid NOT NULL, "mosque_id" uuid NOT NULL, "version" smallint NOT NULL DEFAULT '1', "direction" "public"."memorization_plan_direction_enum" NOT NULL DEFAULT 'backward', "start_page" smallint NOT NULL, "target_page" smallint, "new_pages" numeric(3,1) NOT NULL DEFAULT '1', "review_pages" smallint NOT NULL DEFAULT '2', "study_days" smallint array NOT NULL DEFAULT '{6,0,1,2,3,4}', CONSTRAINT "PK_3f2f3e0efefaf475628f5377fe2" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b45f3368f3092ae04643c2cb8a" ON "memorization_plan" ("deleted_at") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_4d09143b92fe891b02d0adabe8" ON "memorization_plan" ("student_id") WHERE deleted_at IS NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_3efbad00f253a41f580215ac1e" ON "memorization_plan" ("mosque_id") `);
        await queryRunner.query(`ALTER TABLE "memorization_plan" ADD CONSTRAINT "FK_96cf5b2930006dd3c0bd3270530" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "memorization_plan" ADD CONSTRAINT "FK_3efbad00f253a41f580215ac1e2" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "memorization_plan" DROP CONSTRAINT IF EXISTS "FK_3efbad00f253a41f580215ac1e2"`);
        await queryRunner.query(`ALTER TABLE "memorization_plan" DROP CONSTRAINT IF EXISTS "FK_96cf5b2930006dd3c0bd3270530"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_3efbad00f253a41f580215ac1e"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_4d09143b92fe891b02d0adabe8"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_b45f3368f3092ae04643c2cb8a"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "memorization_plan"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."memorization_plan_direction_enum"`);
    }

}
