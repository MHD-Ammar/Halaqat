import { MigrationInterface, QueryRunner } from "typeorm";

/**
 * League weeks now follow the commitment's week, Saturday to Friday. Every
 * open row of the old weeks, which started on a UTC Sunday, closes with no
 * place, so no days count in two weeks; each student's next row starts on a
 * Saturday, in the league of their latest row (never one they were moved down
 * to). A result of an old week not seen yet is set aside, since the "last
 * week" window looks for a Saturday week.
 */
export class CloseSundayLeagueWeeks1798666570024 implements MigrationInterface {
  name = "CloseSundayLeagueWeeks1798666570024";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`SET LOCAL lock_timeout = '5s'`);
    // Nobody moves down any more: an open old week that began after a move down
    // goes back to the league the student was in before it
    await queryRunner.query(
      `UPDATE "student_league" sl SET "tier_id" = prev."tier_id"
       FROM "student_league" prev
       WHERE sl."result" IS NULL AND extract(dow FROM sl."week_start") <> 6
         AND prev."student_id" = sl."student_id" AND prev."result" = 'relegated'
         AND prev."week_start" = (
           SELECT max(p."week_start") FROM "student_league" p
           WHERE p."student_id" = sl."student_id" AND p."week_start" < sl."week_start"
         )`,
    );
    await queryRunner.query(
      `UPDATE "student_league" SET "result" = 'stayed', "result_seen_at" = now()
       WHERE "result" IS NULL AND extract(dow FROM "week_start") <> 6`,
    );
    await queryRunner.query(
      `UPDATE "student_league" SET "result_seen_at" = now()
       WHERE "result_seen_at" IS NULL AND extract(dow FROM "week_start") <> 6`,
    );
  }

  public async down(): Promise<void> {
    // The closed weeks stay closed: the old Sunday weeks are gone
  }
}
