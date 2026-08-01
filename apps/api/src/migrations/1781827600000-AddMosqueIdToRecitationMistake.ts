import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Denormalizes `mosque_id` onto the `recitation_mistake` table.
 *
 * Backfilled from the owning STUDENT (student_id is NOT NULL with a CASCADE FK and
 * student.mosque_id is NOT NULL), mirroring the runtime write path. recitation_id is
 * nullable here, so the student — not the recitation — is the reliable backfill source.
 * The column is added nullable, backfilled, then promoted to NOT NULL — safe on empty
 * or populated tables.
 */
export class AddMosqueIdToRecitationMistake1781827600000
  implements MigrationInterface
{
  name = "AddMosqueIdToRecitationMistake1781827600000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Fail fast instead of queueing behind a conflicting lock — prevents a stuck
    // migration from cascading into an outage once this table holds real data.
    // Scoped to this migration's transaction, so it never leaks to the pool.
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);

    await queryRunner.query(
      `ALTER TABLE "recitation_mistake" ADD "mosque_id" uuid`,
    );

    await queryRunner.query(`
      UPDATE "recitation_mistake" AS rm
      SET "mosque_id" = s."mosque_id"
      FROM "student" AS s
      WHERE rm."student_id" = s."id"
    `);

    await queryRunner.query(
      `ALTER TABLE "recitation_mistake" ALTER COLUMN "mosque_id" SET NOT NULL`,
    );

    await queryRunner.query(`
      ALTER TABLE "recitation_mistake"
      ADD CONSTRAINT "FK_recitation_mistake_mosque"
      FOREIGN KEY ("mosque_id") REFERENCES "mosque"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_recitation_mistake_mosque_created"
      ON "recitation_mistake" ("mosque_id", "created_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Unqualified + IF EXISTS: mirrors the unqualified CREATE in up() (schema is
    // resolved via search_path) and keeps rollback idempotent.
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_recitation_mistake_mosque_created"`,
    );
    await queryRunner.query(
      `ALTER TABLE "recitation_mistake" DROP CONSTRAINT IF EXISTS "FK_recitation_mistake_mosque"`,
    );
    await queryRunner.query(
      `ALTER TABLE "recitation_mistake" DROP COLUMN IF EXISTS "mosque_id"`,
    );
  }
}
