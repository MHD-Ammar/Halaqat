import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * The exam lab on the server: each mosque's exam rules, the pages and the
 * mistakes of each question, word mistakes kept with their exam, and a
 * question score that can hold half points (kept, not dropped).
 */

export class ExamLabOnTheServer1798447405885 implements MigrationInterface {
    name = 'ExamLabOnTheServer1798447405885'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`ALTER TABLE "mosque" ADD "exam_rules" jsonb`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ADD "exam_id" uuid`);
        await queryRunner.query(`ALTER TABLE "exam_question" ADD "from_page" smallint`);
        await queryRunner.query(`ALTER TABLE "exam_question" ADD "to_page" smallint`);
        await queryRunner.query(`ALTER TABLE "exam_question" ADD "mistakes" jsonb`);
        await queryRunner.query(`ALTER TABLE "exam_question" ALTER COLUMN "achieved_score" TYPE double precision USING "achieved_score"::double precision`);
        await queryRunner.query(`CREATE INDEX "IDX_24ade898b8f4069143d0d1c8e4" ON "recitation_mistake" ("exam_id") `);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ADD CONSTRAINT "FK_24ade898b8f4069143d0d1c8e4d" FOREIGN KEY ("exam_id") REFERENCES "exam"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "recitation_mistake" DROP CONSTRAINT IF EXISTS "FK_24ade898b8f4069143d0d1c8e4d"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_24ade898b8f4069143d0d1c8e4"`);
        await queryRunner.query(`ALTER TABLE "exam_question" ALTER COLUMN "achieved_score" TYPE integer USING round("achieved_score")::integer`);
        await queryRunner.query(`ALTER TABLE "exam_question" DROP COLUMN IF EXISTS "mistakes"`);
        await queryRunner.query(`ALTER TABLE "exam_question" DROP COLUMN IF EXISTS "to_page"`);
        await queryRunner.query(`ALTER TABLE "exam_question" DROP COLUMN IF EXISTS "from_page"`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" DROP COLUMN IF EXISTS "exam_id"`);
        await queryRunner.query(`ALTER TABLE "mosque" DROP COLUMN IF EXISTS "exam_rules"`);
    }

}
