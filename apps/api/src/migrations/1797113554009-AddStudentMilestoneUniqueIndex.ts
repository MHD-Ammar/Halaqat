import { MigrationInterface, QueryRunner } from "typeorm";

export class AddStudentMilestoneUniqueIndex1797113554009 implements MigrationInterface {
    name = 'AddStudentMilestoneUniqueIndex1797113554009'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
        await queryRunner.query(`CREATE INDEX "IDX_1956d3f05c231054537c9279ca" ON "student_milestones" ("milestone_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "IDX_78d7e2f91ebc2c18168172d17b" ON "student_milestones" ("student_id", "milestone_id") `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_78d7e2f91ebc2c18168172d17b"`);
        await queryRunner.query(`DROP INDEX IF EXISTS "IDX_1956d3f05c231054537c9279ca"`);
    }

}
