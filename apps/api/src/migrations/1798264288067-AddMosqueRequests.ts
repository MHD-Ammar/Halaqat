import { MigrationInterface, QueryRunner } from "typeorm";

export class AddMosqueRequests1798264288067 implements MigrationInterface {
    name = 'AddMosqueRequests1798264288067'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`CREATE TYPE "public"."mosque_request_status_enum" AS ENUM('pending', 'approved', 'rejected')`);
        await queryRunner.query(`CREATE TABLE "mosque_request" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "mosque_name" character varying(100) NOT NULL, "city" character varying(100), "admin_name" character varying(100) NOT NULL, "email" character varying(255) NOT NULL, "phone_number" character varying(20) NOT NULL, "password_hash" character varying, "note" character varying(500), "status" "public"."mosque_request_status_enum" NOT NULL DEFAULT 'pending', "decided_at" TIMESTAMP WITH TIME ZONE, "mosque_id" uuid, CONSTRAINT "PK_b902d3d511c97fffe1f64c2abcf" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_7aa5c1da7cb1bceb787ebe6ad6" ON "mosque_request" ("deleted_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_601a55b77b8e9b0b3742af1d94" ON "mosque_request" ("email") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_85e35ecbf33c1e26b72b1d8af7" ON "mosque_request" ("email") WHERE status = 'pending'`);
        await queryRunner.query(`ALTER TABLE "user" ADD "is_platform_owner" boolean NOT NULL DEFAULT false`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "user" DROP COLUMN IF EXISTS "is_platform_owner"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_85e35ecbf33c1e26b72b1d8af7"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_601a55b77b8e9b0b3742af1d94"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_7aa5c1da7cb1bceb787ebe6ad6"`);
        await queryRunner.query(`DROP TABLE IF EXISTS "mosque_request"`);
        await queryRunner.query(`DROP TYPE IF EXISTS "public"."mosque_request_status_enum"`);
    }

}
