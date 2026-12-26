import { MigrationInterface, QueryRunner } from "typeorm";

export class AddParentAccess1798268316420 implements MigrationInterface {
    name = 'AddParentAccess1798268316420'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`CREATE TABLE "parent_access" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "student_id" uuid NOT NULL, "mosque_id" uuid NOT NULL, "token" character varying(64) NOT NULL, "code_hash" character varying(100) NOT NULL, "wrong_codes" smallint NOT NULL DEFAULT '0', "locked_until" TIMESTAMP WITH TIME ZONE, "teacher_note" character varying(500), "note_updated_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_eca9783fab6fa9c166426b1abfe" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_d6f556fb1d6d5ebde67ee63d87" ON "parent_access" ("deleted_at") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_a77f528501de32cb1a3e1e2623" ON "parent_access" ("student_id") WHERE deleted_at IS NULL`);
        await queryRunner.query(`CREATE INDEX "IDX_064d0c65e9085903116d7afffb" ON "parent_access" ("mosque_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_a41ce936a5858c26986a8d5195" ON "parent_access" ("token") `);
        await queryRunner.query(`ALTER TABLE "parent_access" ADD CONSTRAINT "FK_6d147c1c99d2b8b6e444d286a07" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "parent_access" ADD CONSTRAINT "FK_064d0c65e9085903116d7afffbf" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "parent_access" DROP CONSTRAINT IF EXISTS "FK_064d0c65e9085903116d7afffbf"`);
        await queryRunner.query(`ALTER TABLE "parent_access" DROP CONSTRAINT IF EXISTS "FK_6d147c1c99d2b8b6e444d286a07"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_a41ce936a5858c26986a8d5195"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_064d0c65e9085903116d7afffb"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_a77f528501de32cb1a3e1e2623"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_d6f556fb1d6d5ebde67ee63d87"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "parent_access"`);
    }

}
