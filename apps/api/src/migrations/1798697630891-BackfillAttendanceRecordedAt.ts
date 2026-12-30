import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * Marks the attendance rows already saved before rows remembered it, and when
 * each register was last saved on its own day. It errs on the safe side, as
 * badges are never taken back: a row nobody saved stays unsaved and counts
 * for nothing. Accepted loss: the old screen saved only changed rows and never
 * closed a register, so past days where a student came (left as the default
 * "present") don't count toward comebacks or kept weeks. Counting a whole
 * register once any row changed was rejected, because a supervisor's one
 * correction would vouch for rows nobody looked at. Stored times are taken as
 * UTC, as the app keeps them now. A database written in another zone before
 * (a laptop's, say) is off by its offset: start it over with pnpm db:reset.
 * There is no live data yet.
 */
export class BackfillAttendanceRecordedAt1798697630891 implements MigrationInterface {
  name = "BackfillAttendanceRecordedAt1798697630891";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    // The end of each register's day in its mosque's zone (one Postgres
    // doesn't know reads as UTC)
    await queryRunner.query(`CREATE TEMP TABLE session_day_end ON COMMIT DROP AS
      SELECT s."id", ((s."date" + 1)::timestamp AT TIME ZONE COALESCE(
               (SELECT z."name" FROM pg_timezone_names z WHERE z."name" = m."time_zone" LIMIT 1), 'UTC'))
               AT TIME ZONE 'UTC' AS day_end
        FROM "session" s JOIN "mosque" m ON m."id" = s."mosque_id"`);
    // A row someone changed was saved (the register's save, or a correction).
    // The rows around it left no trace: a correction by a supervisor says
    // nothing about them, so they stay unsaved. Its first save is unknown: a
    // row of that day changed later is taken as saved by the end of that day.
    await queryRunner.query(`UPDATE "attendance" a SET "recorded_at" = CASE
             WHEN a."created_at" < e.day_end THEN LEAST(a."updated_at", e.day_end - interval '1 second')
             ELSE a."updated_at" END
           FROM session_day_end e
          WHERE e."id" = a."session_id" AND a."deleted_at" IS NULL AND a."recorded_at" IS NULL
            AND a."updated_at" > a."created_at"`);
    // A register the teacher closed counts as saved, as closing meant until now,
    // for the rows it held then (a student who joined later wasn't on it)
    await queryRunner.query(`UPDATE "attendance" a SET "recorded_at" = s."updated_at" FROM "session" s
           WHERE s."id" = a."session_id" AND s."status" = 'CLOSED' AND a."recorded_at" IS NULL
             AND a."deleted_at" IS NULL AND a."created_at" <= s."updated_at"`);
    // The register's last save on its own day: the latest row saved before it ended
    await queryRunner.query(`UPDATE "session" s SET "day_saved_at" = saved.at
           FROM (SELECT a."session_id", max(a."recorded_at") AS at
                   FROM "attendance" a JOIN session_day_end e ON e."id" = a."session_id"
                  WHERE a."deleted_at" IS NULL AND a."recorded_at" < e.day_end
                  GROUP BY a."session_id") saved
          WHERE saved."session_id" = s."id" AND s."day_saved_at" IS NULL`);
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    // Nothing to undo: the columns go with the migrations that added them
  }
}
