import { MigrationInterface, QueryRunner } from "typeorm";

/** Students mark their review at home: one row a day, small activity points. */

export class AddHomeReview1798654861432 implements MigrationInterface {
  name = "AddHomeReview1798654861432";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(
      `CREATE TABLE "home_review" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "student_id" uuid NOT NULL, "mosque_id" uuid NOT NULL, "day" date NOT NULL, "pages" smallint array NOT NULL, CONSTRAINT "UQ_406570d3b0b689a331dbafb70fb" UNIQUE ("student_id", "day"), CONSTRAINT "PK_9f6eaf8f71d323f4f024db2e3b4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_19319d42d93d3e2201024971f4" ON "home_review" ("deleted_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1c5b096798b31b5b258e92873c" ON "home_review" ("mosque_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "home_review" ADD CONSTRAINT "FK_4f68afb32b43bab54ca3d35bbdf" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "home_review" ADD CONSTRAINT "FK_1c5b096798b31b5b258e92873c7" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "home_review" DROP CONSTRAINT IF EXISTS "FK_1c5b096798b31b5b258e92873c7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "home_review" DROP CONSTRAINT IF EXISTS "FK_4f68afb32b43bab54ca3d35bbdf"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_1c5b096798b31b5b258e92873c"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_19319d42d93d3e2201024971f4"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "home_review"`);
  }
}
