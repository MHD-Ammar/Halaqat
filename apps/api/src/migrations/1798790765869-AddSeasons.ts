import { MigrationInterface, QueryRunner } from "typeorm";

export class AddSeasons1798790765869 implements MigrationInterface {
  name = "AddSeasons1798790765869";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(
      `CREATE TABLE "season" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "mosque_id" uuid NOT NULL, "name" character varying(80) NOT NULL, "story" character varying(500), "starts_on" date NOT NULL, "ends_on" date NOT NULL, "created_by_id" uuid, CONSTRAINT "PK_8ac0d081dbdb7ab02d166bcda9f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_6b0cc71d2157a40c4768e645bc" ON "season" ("deleted_at") `);
    await queryRunner.query(`CREATE INDEX "IDX_66cc29ddf819cf5f7b3d6b79b0" ON "season" ("mosque_id") `);
    await queryRunner.query(
      `ALTER TABLE "season" ADD CONSTRAINT "FK_66cc29ddf819cf5f7b3d6b79b07" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "season" ADD CONSTRAINT "FK_1b3f992a19f8fc03eec3362f887" FOREIGN KEY ("created_by_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "season" DROP CONSTRAINT IF EXISTS "FK_1b3f992a19f8fc03eec3362f887"`);
    await queryRunner.query(`ALTER TABLE "season" DROP CONSTRAINT IF EXISTS "FK_66cc29ddf819cf5f7b3d6b79b07"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_66cc29ddf819cf5f7b3d6b79b0"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_6b0cc71d2157a40c4768e645bc"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "season"`);
  }
}
