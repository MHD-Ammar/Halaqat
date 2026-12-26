import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Data cleanup before the unique (student_id, milestone_id) index.
 *
 * Milestones used to be unlocked by a read-then-insert with no constraint, so
 * concurrent XP awards could create the same milestone twice for a student.
 * Keep one row per pair: a claimed row if there is one, otherwise the oldest.
 */
export class DedupeStudentMilestones1797107860292 implements MigrationInterface {
  name = "DedupeStudentMilestones1797107860292";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    await queryRunner.query(`
      DELETE FROM "student_milestones" sm
      USING (
        SELECT "id",
               ROW_NUMBER() OVER (
                 PARTITION BY "student_id", "milestone_id"
                 ORDER BY "is_claimed" DESC, "created_at" ASC, "id" ASC
               ) AS rn
        FROM "student_milestones"
      ) ranked
      WHERE sm."id" = ranked."id" AND ranked.rn > 1
    `);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Deleted duplicates can't be restored; they carried no extra data.
  }
}
