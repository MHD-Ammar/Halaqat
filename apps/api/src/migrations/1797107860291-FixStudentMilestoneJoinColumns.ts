import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * P1-6: `student_milestones` had two columns per relation. The entity wrote
 * `student_id`/`milestone_id` (NOT NULL, the real data), but its `@JoinColumn`s
 * pointed at extra camelCase columns `studentId`/`milestoneId`, which were never
 * filled and carried the foreign keys. So loading the `milestone` relation always
 * returned null: unlocked milestones were filtered out of the student portal and
 * claiming one failed.
 *
 * The entity now joins on `student_id`/`milestone_id`. This migration:
 *   1) copies any value that only exists in the camelCase columns (defensive),
 *   2) removes rows whose student or milestone no longer exists (they had no FK,
 *      so orphans are possible, and the new FKs would refuse them),
 *   3) drops the camelCase FKs and columns,
 *   4) adds the FKs on the snake_case columns (default TypeORM names, matching
 *      what `migration:generate` produces, so later generates stay clean).
 */
export class FixStudentMilestoneJoinColumns1797107860291
  implements MigrationInterface
{
  name = "FixStudentMilestoneJoinColumns1797107860291";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);

    // 1) Defensive backfill (student_id/milestone_id are NOT NULL, so normally a no-op).
    await queryRunner.query(`
      UPDATE "student_milestones"
         SET "student_id" = COALESCE("student_id", "studentId"),
             "milestone_id" = COALESCE("milestone_id", "milestoneId")
       WHERE "studentId" IS NOT NULL OR "milestoneId" IS NOT NULL
    `);

    // 2) Orphans would block the new foreign keys.
    await queryRunner.query(`
      DELETE FROM "student_milestones" sm
       WHERE NOT EXISTS (SELECT 1 FROM "student" s WHERE s."id" = sm."student_id")
          OR NOT EXISTS (SELECT 1 FROM "milestone_rewards" m WHERE m."id" = sm."milestone_id")
    `);

    // 3) Drop the unused camelCase relation columns and their FKs.
    await queryRunner.query(`ALTER TABLE "student_milestones" DROP CONSTRAINT IF EXISTS "FK_ca794865c142a40c758f296050e"`);
    await queryRunner.query(`ALTER TABLE "student_milestones" DROP CONSTRAINT IF EXISTS "FK_366145e027eca56e0ea7a100d71"`);
    await queryRunner.query(`ALTER TABLE "student_milestones" DROP COLUMN IF EXISTS "studentId"`);
    await queryRunner.query(`ALTER TABLE "student_milestones" DROP COLUMN IF EXISTS "milestoneId"`);

    // 4) Foreign keys on the columns the entity actually writes.
    await queryRunner.query(`ALTER TABLE "student_milestones" ADD CONSTRAINT "FK_d9aff776b013c64eb8682bc38ac" FOREIGN KEY ("student_id") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "student_milestones" ADD CONSTRAINT "FK_1956d3f05c231054537c9279caa" FOREIGN KEY ("milestone_id") REFERENCES "milestone_rewards"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "student_milestones" DROP CONSTRAINT IF EXISTS "FK_1956d3f05c231054537c9279caa"`);
    await queryRunner.query(`ALTER TABLE "student_milestones" DROP CONSTRAINT IF EXISTS "FK_d9aff776b013c64eb8682bc38ac"`);
    await queryRunner.query(`ALTER TABLE "student_milestones" ADD "milestoneId" uuid`);
    await queryRunner.query(`ALTER TABLE "student_milestones" ADD "studentId" uuid`);
    await queryRunner.query(`ALTER TABLE "student_milestones" ADD CONSTRAINT "FK_366145e027eca56e0ea7a100d71" FOREIGN KEY ("studentId") REFERENCES "student"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    await queryRunner.query(`ALTER TABLE "student_milestones" ADD CONSTRAINT "FK_ca794865c142a40c758f296050e" FOREIGN KEY ("milestoneId") REFERENCES "milestone_rewards"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
  }
}
