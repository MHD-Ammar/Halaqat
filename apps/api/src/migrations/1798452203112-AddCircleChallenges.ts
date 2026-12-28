import { MigrationInterface, QueryRunner } from "typeorm";

/** A goal the whole circle works toward together (reference study, part 5). */
export class AddCircleChallenges1798452203112 implements MigrationInterface {
    name = 'AddCircleChallenges1798452203112'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`CREATE TYPE "public"."circle_challenge_metric_enum" AS ENUM('REVIEW_PAGES', 'NEW_PAGES', 'ATTENDANCE')`);
        await queryRunner.query(`CREATE TABLE "circle_challenge" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "circle_id" uuid NOT NULL, "mosque_id" uuid NOT NULL, "metric" "public"."circle_challenge_metric_enum" NOT NULL, "target" integer NOT NULL, "weekly_cap" smallint NOT NULL, "start_date" date NOT NULL, "end_date" date NOT NULL, "reward" character varying(200), "created_by_id" uuid, CONSTRAINT "PK_5a096397fd59d2eac419eb9357e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_233bb86ceb7ee97cdcb409773a" ON "circle_challenge" ("deleted_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_52452026b9857a8a45c4bd583a" ON "circle_challenge" ("circle_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_b67874453c71d5390303526c96" ON "circle_challenge" ("mosque_id") `);
        await queryRunner.query(`ALTER TABLE "circle_challenge" ADD CONSTRAINT "FK_52452026b9857a8a45c4bd583ae" FOREIGN KEY ("circle_id") REFERENCES "circle"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "circle_challenge" ADD CONSTRAINT "FK_b67874453c71d5390303526c96b" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "circle_challenge" ADD CONSTRAINT "FK_451c2f6a65ad87456bc6204ea01" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "circle_challenge" DROP CONSTRAINT IF EXISTS "FK_451c2f6a65ad87456bc6204ea01"`);
        await queryRunner.query(`ALTER TABLE "circle_challenge" DROP CONSTRAINT IF EXISTS "FK_b67874453c71d5390303526c96b"`);
        await queryRunner.query(`ALTER TABLE "circle_challenge" DROP CONSTRAINT IF EXISTS "FK_52452026b9857a8a45c4bd583ae"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_b67874453c71d5390303526c96"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_52452026b9857a8a45c4bd583a"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_233bb86ceb7ee97cdcb409773a"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "circle_challenge"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."circle_challenge_metric_enum"`);
    }

}
