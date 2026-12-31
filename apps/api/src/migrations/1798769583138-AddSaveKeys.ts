import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSaveKeys1798769583138 implements MigrationInterface {
  name = "AddSaveKeys1798769583138";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(
      `CREATE TABLE "save_key" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "owner_id" uuid NOT NULL, "key" character varying(64) NOT NULL, "fingerprint" character varying(64) NOT NULL, "answered_at" TIMESTAMP WITH TIME ZONE, "ended_unanswered_at" TIMESTAMP WITH TIME ZONE, "response" jsonb, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_d4ad7949d14545aedeb53d15aa4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a602dc2cb1a4548e0a87151d29" ON "save_key" ("created_at") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_e3b474f4b9ef832c98b450089c" ON "save_key" ("owner_id", "key") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_e3b474f4b9ef832c98b450089c"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_a602dc2cb1a4548e0a87151d29"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "save_key"`);
  }
}
