import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * How well each student holds each page, computed from the recitations.
 * A database that already had recitations fills it with `pnpm memory:rebuild`.
 */

export class AddPageMemory1798272640023 implements MigrationInterface {
    name = 'AddPageMemory1798272640023'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`CREATE TABLE "page_memory" ("student_id" uuid NOT NULL, "page" smallint NOT NULL, "mosque_id" uuid NOT NULL, "stability" double precision NOT NULL, "difficulty" double precision NOT NULL, "state" smallint NOT NULL, "reps" integer NOT NULL, "lapses" integer NOT NULL, "last_review" TIMESTAMP WITH TIME ZONE NOT NULL, "learned" boolean NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_19e1865ed54a291891f8dabac9d" PRIMARY KEY ("student_id", "page"))`);
        await queryRunner.query(`CREATE INDEX "IDX_3547f22bd1db15d2d2d5394f9d" ON "page_memory" ("mosque_id") `);
        await queryRunner.query(`ALTER TABLE "page_memory" ADD CONSTRAINT "FK_6df890d941546b3b86e4ac1f00d" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "page_memory" ADD CONSTRAINT "FK_3547f22bd1db15d2d2d5394f9da" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "page_memory" DROP CONSTRAINT IF EXISTS "FK_3547f22bd1db15d2d2d5394f9da"`);
        await queryRunner.query(`ALTER TABLE "page_memory" DROP CONSTRAINT IF EXISTS "FK_6df890d941546b3b86e4ac1f00d"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_3547f22bd1db15d2d2d5394f9d"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "page_memory"`);
    }

}
