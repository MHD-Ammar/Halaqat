import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Denormalizes `mosque_id` onto the `recitation` table.
 *
 * Backfilled from the owning STUDENT (student_id is NOT NULL with a CASCADE FK and
 * student.mosque_id is NOT NULL), mirroring the runtime write path. The column is
 * added nullable, backfilled, then promoted to NOT NULL — safe on empty or populated
 * tables.
 */
export class AddMosqueIdToRecitation1781827500000
  implements MigrationInterface
{
  name = "AddMosqueIdToRecitation1781827500000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Fail fast instead of queueing behind a conflicting lock — prevents a stuck
    // migration from cascading into an outage once this table holds real data.
    // Scoped to this migration's transaction, so it never leaks to the pool.
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);

    await queryRunner.query(
      `ALTER TABLE "recitation" ADD "mosque_id" uuid`,
    );

    await queryRunner.query(`
      UPDATE "recitation" AS r
      SET "mosque_id" = s."mosque_id"
      FROM "student" AS s
      WHERE r."student_id" = s."id"
    `);

    await queryRunner.query(
      `ALTER TABLE "recitation" ALTER COLUMN "mosque_id" SET NOT NULL`,
    );

    await queryRunner.query(`
      ALTER TABLE "recitation"
      ADD CONSTRAINT "FK_recitation_mosque"
      FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_recitation_mosque_created"
      ON "recitation" ("mosque_id", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Unqualified + IF EXISTS: mirrors the unqualified CREATE in up() (schema is
    // resolved via search_path) and keeps rollback idempotent.
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_recitation_mosque_created"`,
    );
    await queryRunner.query(
      `ALTER TABLE "recitation" DROP CONSTRAINT IF EXISTS "FK_recitation_mosque"`,
    );
    await queryRunner.query(
      `ALTER TABLE "recitation" DROP COLUMN IF EXISTS "mosque_id"`,
    );
  }
}
