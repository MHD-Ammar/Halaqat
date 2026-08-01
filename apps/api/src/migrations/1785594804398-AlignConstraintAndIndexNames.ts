import { MigrationInterface, QueryRunner } from "typeorm";

export class AlignConstraintAndIndexNames1785594804398 implements MigrationInterface {
    name = 'AlignConstraintAndIndexNames1785594804398'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "student_mushaf_state" DROP CONSTRAINT "FK_student_mushaf_state_student"`);
        await queryRunner.query(`ALTER TABLE "recitation" DROP CONSTRAINT "FK_recitation_mosque"`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" DROP CONSTRAINT "FK_recitation_mistake_mosque"`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" DROP CONSTRAINT "FK_recitation_mistake_student"`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" DROP CONSTRAINT "FK_recitation_mistake_recitation"`);
        await queryRunner.query(`ALTER TABLE "attendance" DROP CONSTRAINT "FK_attendance_mosque"`);
        await queryRunner.query(`ALTER TABLE "quest_completion" DROP CONSTRAINT "FK_quest_completion_mosque"`);
        await queryRunner.query(`ALTER TABLE "point_transaction" DROP CONSTRAINT "FK_point_transaction_mosque"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_student_mushaf_state_deleted"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_student_mushaf_state_student_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_recitation_mosque_created"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_recitation_mistake_deleted"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_recitation_mistake_recitation_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_recitation_mistake_student_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_recitation_mistake_student_page"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_recitation_mistake_student_word"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_recitation_mistake_mosque_created"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_attendance_mosque_created"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_quest_completion_mosque_completed"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_point_transaction_mosque_created"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_daily_submission_campaign_id"`);
        await queryRunner.query(`ALTER TABLE "daily_submission" DROP CONSTRAINT "UQ_unique_daily_submission"`);
        await queryRunner.query(`ALTER TYPE "public"."mistake_type_enum" RENAME TO "mistake_type_enum_old"`);
        await queryRunner.query(`CREATE TYPE "public"."recitation_mistake_mistake_type_enum" AS ENUM('MEMORIZATION', 'TAJWEED', 'TASHKEEL')`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ALTER COLUMN "mistake_type" TYPE "public"."recitation_mistake_mistake_type_enum" USING "mistake_type"::"text"::"public"."recitation_mistake_mistake_type_enum"`);
        await queryRunner.query(`DROP TYPE "public"."mistake_type_enum_old"`);
        await queryRunner.query(`CREATE INDEX "IDX_d8f0c75077f1e6efde4b55c080" ON "student_mushaf_state" ("deleted_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_d4ccaebd92a2cf89fa7448c924" ON "student_mushaf_state" ("student_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_8d835fa37e838ecd050d318550" ON "recitation" ("mosque_id", "created_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_c24d6669bc86d6a4b04533cfc1" ON "recitation_mistake" ("deleted_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_8f12e771c2c3d0100d1c910341" ON "recitation_mistake" ("recitation_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_7104b326ba960ce75026e01d0c" ON "recitation_mistake" ("student_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_7f1dedbadc9046cebcf437055f" ON "recitation_mistake" ("mosque_id", "created_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_558015b48d3d7222a19eaefef8" ON "recitation_mistake" ("student_id", "word_location") `);
        await queryRunner.query(`CREATE INDEX "IDX_bf12bbddfb1d05d60dd6ada78d" ON "recitation_mistake" ("student_id", "page_number") `);
        await queryRunner.query(`CREATE INDEX "IDX_acd02e79e0f00d5d24047a59dc" ON "attendance" ("mosque_id", "created_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_552e8618754f3accfae5768186" ON "quest_completion" ("mosque_id", "completed_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_d2e46160c8b6dde9e034386277" ON "point_transaction" ("mosque_id", "created_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_b915bf2482cf3d5c32235a4216" ON "daily_submission" ("campaign_id") `);
        await queryRunner.query(`ALTER TABLE "daily_submission" ADD CONSTRAINT "UQ_83d8f6400c9158bd596f7420ebd" UNIQUE ("student_id", "submission_date", "campaign_id")`);
        await queryRunner.query(`ALTER TABLE "student_mushaf_state" ADD CONSTRAINT "FK_d4ccaebd92a2cf89fa7448c924f" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recitation" ADD CONSTRAINT "FK_ce19980c45385bda7992bf67d84" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ADD CONSTRAINT "FK_8f12e771c2c3d0100d1c9103415" FOREIGN KEY ("recitation_id") REFERENCES "recitation"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ADD CONSTRAINT "FK_7104b326ba960ce75026e01d0cd" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ADD CONSTRAINT "FK_776fce6ac9fcc60e93f85fbc1fe" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "attendance" ADD CONSTRAINT "FK_780a0f3026fe93855a4ec26cfc4" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "quest_completion" ADD CONSTRAINT "FK_b334ee02805fe0ceb15edfa149e" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "point_transaction" ADD CONSTRAINT "FK_ddc7fba7aa0afd943f7691cb5fd" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "point_transaction" DROP CONSTRAINT "FK_ddc7fba7aa0afd943f7691cb5fd"`);
        await queryRunner.query(`ALTER TABLE "quest_completion" DROP CONSTRAINT "FK_b334ee02805fe0ceb15edfa149e"`);
        await queryRunner.query(`ALTER TABLE "attendance" DROP CONSTRAINT "FK_780a0f3026fe93855a4ec26cfc4"`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" DROP CONSTRAINT "FK_776fce6ac9fcc60e93f85fbc1fe"`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" DROP CONSTRAINT "FK_7104b326ba960ce75026e01d0cd"`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" DROP CONSTRAINT "FK_8f12e771c2c3d0100d1c9103415"`);
        await queryRunner.query(`ALTER TABLE "recitation" DROP CONSTRAINT "FK_ce19980c45385bda7992bf67d84"`);
        await queryRunner.query(`ALTER TABLE "student_mushaf_state" DROP CONSTRAINT "FK_d4ccaebd92a2cf89fa7448c924f"`);
        await queryRunner.query(`ALTER TABLE "daily_submission" DROP CONSTRAINT "UQ_83d8f6400c9158bd596f7420ebd"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_b915bf2482cf3d5c32235a4216"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d2e46160c8b6dde9e034386277"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_552e8618754f3accfae5768186"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_acd02e79e0f00d5d24047a59dc"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bf12bbddfb1d05d60dd6ada78d"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_558015b48d3d7222a19eaefef8"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7f1dedbadc9046cebcf437055f"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_7104b326ba960ce75026e01d0c"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8f12e771c2c3d0100d1c910341"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c24d6669bc86d6a4b04533cfc1"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_8d835fa37e838ecd050d318550"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d4ccaebd92a2cf89fa7448c924"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_d8f0c75077f1e6efde4b55c080"`);
        await queryRunner.query(`CREATE TYPE "public"."mistake_type_enum_old" AS ENUM('MEMORIZATION', 'TAJWEED', 'TASHKEEL')`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ALTER COLUMN "mistake_type" TYPE "public"."mistake_type_enum_old" USING "mistake_type"::"text"::"public"."mistake_type_enum_old"`);
        await queryRunner.query(`DROP TYPE "public"."recitation_mistake_mistake_type_enum"`);
        await queryRunner.query(`ALTER TYPE "public"."mistake_type_enum_old" RENAME TO "mistake_type_enum"`);
        await queryRunner.query(`ALTER TABLE "daily_submission" ADD CONSTRAINT "UQ_unique_daily_submission" UNIQUE ("submission_date", "student_id", "campaign_id")`);
        await queryRunner.query(`CREATE INDEX "IDX_daily_submission_campaign_id" ON "daily_submission" ("campaign_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_point_transaction_mosque_created" ON "point_transaction" ("created_at", "mosque_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_quest_completion_mosque_completed" ON "quest_completion" ("completed_at", "mosque_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_attendance_mosque_created" ON "attendance" ("created_at", "mosque_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_recitation_mistake_mosque_created" ON "recitation_mistake" ("created_at", "mosque_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_recitation_mistake_student_word" ON "recitation_mistake" ("student_id", "word_location") `);
        await queryRunner.query(`CREATE INDEX "IDX_recitation_mistake_student_page" ON "recitation_mistake" ("student_id", "page_number") `);
        await queryRunner.query(`CREATE INDEX "IDX_recitation_mistake_student_id" ON "recitation_mistake" ("student_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_recitation_mistake_recitation_id" ON "recitation_mistake" ("recitation_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_recitation_mistake_deleted" ON "recitation_mistake" ("deleted_at") `);
        await queryRunner.query(`CREATE INDEX "IDX_recitation_mosque_created" ON "recitation" ("created_at", "mosque_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_student_mushaf_state_student_id" ON "student_mushaf_state" ("student_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_student_mushaf_state_deleted" ON "student_mushaf_state" ("deleted_at") `);
        await queryRunner.query(`ALTER TABLE "point_transaction" ADD CONSTRAINT "FK_point_transaction_mosque" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "quest_completion" ADD CONSTRAINT "FK_quest_completion_mosque" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "attendance" ADD CONSTRAINT "FK_attendance_mosque" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ADD CONSTRAINT "FK_recitation_mistake_recitation" FOREIGN KEY ("recitation_id") REFERENCES "recitation"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ADD CONSTRAINT "FK_recitation_mistake_student" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recitation_mistake" ADD CONSTRAINT "FK_recitation_mistake_mosque" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "recitation" ADD CONSTRAINT "FK_recitation_mosque" FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "student_mushaf_state" ADD CONSTRAINT "FK_student_mushaf_state_student" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

}
