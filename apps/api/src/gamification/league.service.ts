import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, IsNull, LessThan, LessThanOrEqual, MoreThanOrEqual, Repository } from "typeorm";

import { awardXp } from "./award-xp";
import { LeagueTier } from "./entities/league-tier.entity";
import { StudentLeague } from "./entities/student-league.entity";
import {
  compareStandings,
  LEAGUE_DAILY_CAP,
  LEAGUE_SETTLE_GRACE_DAYS,
  leagueView,
  promotionCount,
  settleTable,
  type Standing,
} from "./league-view";
import { databaseDetail, errorSummary, stackWithCauses } from "../common/utils/error-log";
import { addDays, mosqueToday, weekStartOf } from "../common/utils/mosque-day";
import { Season } from "../seasons/entities/season.entity";
import { Student } from "../students/entities/student.entity";

export interface LeagueLeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  currentLevel: number;
  activeTitle: string | null;
  activeAvatarFrame: string | null;
  weeklyXp: number;
  /** Among the places that move up a league this week */
  promotionZone: boolean;
}

/**
 * The weekly league as the student sees it: the first three and their own
 * place, never the bottom of the table (reference study, rule 4).
 */
export interface LeagueLeaderboardResponse {
  leagueName: string;
  leagueNameAr: string;
  leagueIcon: string;
  leagueRank: number;
  top: LeagueLeaderboardEntry[];
  /** The student's own place, or null without points this week: no place, never the bottom */
  me: LeagueLeaderboardEntry | null;
  /** How many places move up a league at the end of the week (0 in the top league) */
  promotionCount: number;
}

export interface LastWeekLeagueResultResponse {
  /** The league has no bottom: an old "relegated" row reads as a kept place */
  result: "promoted" | "stayed";
  /** A season starts this week, so everyone starts in the first league, whatever the result */
  newSeason: boolean;
  finalRank: number | null;
  weeklyXp: number;
  weekStart: string;
  fromTier: {
    id: number;
    rank: number;
    name: string;
    nameAr: string;
    icon: string;
  };
  toTier: {
    id: number;
    rank: number;
    name: string;
    nameAr: string;
    icon: string;
  };
}

@Injectable()
export class LeagueService {
  private readonly logger = new Logger(LeagueService.name);

  constructor(
    @InjectRepository(LeagueTier)
    private readonly leagueTierRepo: Repository<LeagueTier>,
    @InjectRepository(StudentLeague)
    private readonly studentLeagueRepo: Repository<StudentLeague>,
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
    private readonly dataSource: DataSource,
  ) {}

  /**
   * The Saturday the mosque's current week started on. League weeks are the
   * weekly commitment's weeks: Saturday to Friday, in the mosque's time zone.
   */
  private async thisWeek(mosqueId: string): Promise<string> {
    return weekStartOf(await mosqueToday(this.dataSource.manager, mosqueId));
  }

  private mapLegacyTierRankFromLevel(level: number): number {
    if (level >= 21) return 4;
    if (level >= 11) return 3;
    if (level >= 6) return 2;
    return 1;
  }

  /**
   * The league a new week starts in: one up after a week the student moved up
   * in, the same otherwise. An earlier week still waiting to settle gives its
   * own league for now; the settlement moves the row if the student moves up.
   */
  private async startingTierId(
    manager: EntityManager,
    studentId: string,
    mosqueId: string,
    currentLevel: number,
    weekStart: string,
  ): Promise<number> {
    const latest = await manager.findOne(StudentLeague, {
      where: { studentId, weekStart: LessThan(weekStart) },
      relations: ["tier"],
      order: { weekStart: "DESC", createdAt: "DESC" },
    });
    // Within a season, a student whose last league is from before it starts in the first league,
    // also when they missed its first week (ADR 0003)
    const season = await manager.findOne(Season, {
      where: { mosqueId, startsOn: LessThanOrEqual(weekStart), endsOn: MoreThanOrEqual(weekStart) },
      select: ["id", "startsOn"],
      order: { startsOn: "DESC" },
    });
    if (season && (!latest || latest.weekStart < season.startsOn)) {
      const first = await manager.findOne(LeagueTier, { where: {}, order: { rank: "ASC" } });
      if (!first) throw new NotFoundException("League tiers are not initialized");
      return first.id;
    }
    if (latest?.tier) {
      if (latest.result !== "promoted") return latest.tierId;
      const next = await manager.findOne(LeagueTier, { where: { rank: latest.tier.rank + 1 } });
      return next?.id ?? latest.tierId;
    }
    const mappedTier = await manager.findOne(LeagueTier, {
      where: { rank: this.mapLegacyTierRankFromLevel(currentLevel) },
    });
    if (!mappedTier) {
      throw new NotFoundException("League tiers are not initialized");
    }
    return mappedTier.id;
  }

  /** Whether one of the mosque's seasons starts on this Saturday */
  private seasonStartsOn(manager: EntityManager, mosqueId: string, weekStart: string): Promise<boolean> {
    return manager.exists(Season, { where: { mosqueId, startsOn: weekStart } });
  }

  async getOrCreateWeeklyLeague(studentId: string, mosqueId: string, week?: string): Promise<StudentLeague> {
    const weekStart = week ?? (await this.thisWeek(mosqueId));

    const student = await this.studentRepo.findOne({
      where: { id: studentId, mosqueId },
      select: ["id", "currentLevel"],
    });
    if (!student) {
      throw new NotFoundException("Student not found");
    }

    const existing = await this.studentLeagueRepo.findOne({
      where: { studentId, weekStart },
      relations: ["tier"],
    });
    if (existing) {
      return existing;
    }

    const created = this.studentLeagueRepo.create({
      studentId,
      tierId: await this.startingTierId(this.dataSource.manager, studentId, mosqueId, student.currentLevel, weekStart),
      weekStart,
      weeklyXp: 0,
      mosqueId,
      finalRank: null,
      result: null,
      resultSeenAt: null,
    });

    try {
      return await this.studentLeagueRepo.save(created);
    } catch (error) {
      // Handles race condition on unique(student_id, week_start)
      this.logger.warn(`League row race detected for student ${studentId}: ${errorSummary(error)}`);
      const concurrent = await this.studentLeagueRepo.findOne({
        where: { studentId, weekStart },
        relations: ["tier"],
      });
      if (!concurrent) throw error;
      return concurrent;
    }
  }

  /**
   * A student who recites takes part in the league of the session's week,
   * even before they open its page: this week, or an earlier week still
   * waiting to settle (a late Thursday session typed in on Saturday). One
   * light look when the row is there, as it nearly always is.
   */
  async joinWeekOf(studentId: string, mosqueId: string, sessionDay: string): Promise<void> {
    const weekStart = weekStartOf(sessionDay);
    if (await this.studentLeagueRepo.exists({ where: { studentId, weekStart } })) return;
    const thisWeek = await this.thisWeek(mosqueId);
    // The week before, this week or the next (a session typed in near midnight)
    if (weekStart > addDays(thisWeek, 7) || weekStart < addDays(thisWeek, -7)) return;
    if (weekStart >= thisWeek) {
      await this.getOrCreateWeeklyLeague(studentId, mosqueId, weekStart);
      return;
    }
    await this.dataSource.transaction(async (manager) => {
      // While the week settles, the settlement takes in late reciters itself,
      // so this join after the save never waits for it
      if (!(await this.tryLockWeekShared(manager, mosqueId, weekStart))) return;
      await this.joinOpenWeek(manager, [studentId], mosqueId, weekStart);
    });
  }

  /** The lock settling a mosque's week takes, so nobody joins a week while it settles */
  private async lockWeek(manager: EntityManager, mosqueId: string, weekStart: string): Promise<void> {
    await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`league:${mosqueId}:${weekStart}`]);
  }

  /** The same lock, shared with other recitations, without waiting: false while the week settles */
  private async tryLockWeekShared(manager: EntityManager, mosqueId: string, weekStart: string): Promise<boolean> {
    const rows: Array<{ locked: boolean }> = await manager.query(
      `SELECT pg_try_advisory_xact_lock_shared(hashtext($1)) AS locked`,
      [`league:${mosqueId}:${weekStart}`],
    );
    return rows[0]?.locked === true;
  }

  /**
   * Holds the session week's lock, shared, in a recitation's own transaction,
   * so a settlement waits for recitations being saved and counts them. A save
   * that comes while the week is settling waits for it and then belongs to a
   * settled week, which doesn't count it.
   */
  async holdWeekForRecitation(manager: EntityManager, mosqueId: string, sessionId: string): Promise<void> {
    const rows: Array<{ day: string }> = await manager.query(
      `SELECT to_char(date, 'YYYY-MM-DD') AS day FROM session WHERE id = $1`,
      [sessionId],
    );
    if (!rows[0]) return;
    await manager.query(`SELECT pg_advisory_xact_lock_shared(hashtext($1))`, [
      `league:${mosqueId}:${weekStartOf(rows[0].day)}`,
    ]);
  }

  /** Where a week's count ends: the next Saturday */
  private weekEnd(weekStart: string): string {
    return addDays(weekStart, 7);
  }

  /**
   * Adds students to a week of the mosque's league while that week is still
   * open, or has no rows at all yet (a first week typed in after it ended); a
   * settled week stays as it was. For an earlier week, call it holding lockWeek.
   */
  private async joinOpenWeek(manager: EntityManager, studentIds: string[], mosqueId: string, weekStart: string): Promise<void> {
    if (studentIds.length === 0) return;
    const open = await manager.exists(StudentLeague, { where: { mosqueId, weekStart, result: IsNull() } });
    if (!open) {
      // A week with no rows can't open once its settling time has come: it
      // would settle with whoever joined first
      if (addDays(weekStart, 7 + LEAGUE_SETTLE_GRACE_DAYS) <= (await mosqueToday(manager, mosqueId))) return;
      // A week with no rows opens only if no settled old Sunday week counted
      // some of its days (the weeks just before the switch); the ones the
      // switch closed with no place counted nothing
      const coverage: Array<{ covered: boolean }> = await manager.query(
        `SELECT EXISTS (
           SELECT 1 FROM student_league WHERE mosque_id = $1 AND (week_start = $2::date OR (
             extract(dow FROM week_start) <> 6 AND final_rank IS NOT NULL
             AND week_start > $2::date - 7 AND week_start < $2::date + 7))
         ) AS covered`,
        [mosqueId, weekStart],
      );
      if (coverage[0]?.covered) return;
    }
    for (const studentId of studentIds) {
      const student = await manager.findOne(Student, { where: { id: studentId, mosqueId }, select: ["id", "currentLevel"] });
      if (!student) continue;
      await manager
        .createQueryBuilder()
        .insert()
        .into(StudentLeague)
        .values({
          studentId,
          mosqueId,
          weekStart,
          weeklyXp: 0,
          tierId: await this.startingTierId(manager, studentId, mosqueId, student.currentLevel, weekStart),
        })
        .orIgnore()
        .execute();
    }
  }

  /** Students of the mosque with recitations in a week but no place in its league yet */
  private async recitersWithoutRow(manager: EntityManager, mosqueId: string, weekStart: string): Promise<string[]> {
    const rows: Array<{ student_id: string }> = await manager.query(
      `SELECT DISTINCT r.student_id
       FROM recitation r JOIN session s ON s.id = r.session_id AND s.deleted_at IS NULL
       JOIN student st ON st.id = r.student_id AND st.deleted_at IS NULL
       WHERE r.mosque_id = $1 AND r.deleted_at IS NULL AND s.date >= $2 AND s.date < $3
         AND NOT EXISTS (SELECT 1 FROM student_league sl WHERE sl.student_id = r.student_id AND sl.week_start = $2)`,
      [mosqueId, weekStart, this.weekEnd(weekStart)],
    );
    return rows.map((row) => row.student_id);
  }

  /**
   * League points for a week, counted from the recitations the teacher heard:
   * each session day's XP, at most LEAGUE_DAILY_CAP a day, and the session
   * days, which settle a tie. The live table and the settlement both count
   * them from the record, so a backlog of past days comes out right and they
   * always agree. What a student logs alone never counts (reference study,
   * rule 1).
   */
  private async weekPoints(
    manager: EntityManager,
    studentIds: string[],
    weekStart: string,
  ): Promise<Map<string, { points: number; days: number; firstDay: string; firstAt: Date }>> {
    if (studentIds.length === 0) return new Map();
    const rows: Array<{ student_id: string; points: number; days: number; first_day: string; first_at: Date }> =
      await manager.query(
      `SELECT student_id, coalesce(sum(GREATEST(LEAST(day_xp, $4), 0)), 0)::int AS points, count(*)::int AS days,
              to_char(min(date), 'YYYY-MM-DD') AS first_day,
              (array_agg(first_at ORDER BY date))[1] AS first_at FROM (
         SELECT r.student_id, s.date, sum(r.xp_awarded) AS day_xp, min(r.created_at) AS first_at
         FROM recitation r JOIN session s ON s.id = r.session_id AND s.deleted_at IS NULL
         WHERE r.deleted_at IS NULL AND r.student_id = ANY($1) AND s.date >= $2 AND s.date < $3
         GROUP BY r.student_id, s.date
       ) days GROUP BY student_id`,
      [studentIds, weekStart, this.weekEnd(weekStart), LEAGUE_DAILY_CAP],
    );
    return new Map(
      rows.map((row) => [
        row.student_id,
        { points: row.points, days: row.days, firstDay: row.first_day, firstAt: new Date(row.first_at) },
      ]),
    );
  }

  /**
   * Counts the rows' points from the record and sorts them best first: points,
   * then more session days, then who recited first that week (the session
   * day, then when it was saved).
   */
  private async rankRows(manager: EntityManager, rows: StudentLeague[], weekStart: string): Promise<StudentLeague[]> {
    const fresh = await this.weekPoints(
      manager,
      rows.map((row) => row.studentId),
      weekStart,
    );
    for (const row of rows) row.weeklyXp = fresh.get(row.studentId)?.points ?? 0;
    const standing = (row: StudentLeague): Standing => {
      const counted = fresh.get(row.studentId);
      return {
        points: row.weeklyXp,
        days: counted?.days ?? 0,
        firstDay: counted?.firstDay ?? null,
        firstSavedAt: counted ? counted.firstAt.getTime() : null,
        key: row.studentId,
      };
    };
    return rows.sort((a, b) => compareStandings(standing(a), standing(b)));
  }

  async getLeagueLeaderboard(studentId: string, mosqueId: string): Promise<LeagueLeaderboardResponse> {
    const myLeague = await this.getOrCreateWeeklyLeague(studentId, mosqueId);

    const myLeagueWithTier = myLeague.tier
      ? myLeague
      : await this.studentLeagueRepo.findOne({
          where: { id: myLeague.id },
          relations: ["tier"],
        });

    if (!myLeagueWithTier?.tier) {
      throw new NotFoundException("League tier not found");
    }

    const tier = myLeagueWithTier.tier;
    const tiers = await this.leagueTierRepo.find({ order: { rank: "ASC" } });
    const maxRank = tiers.length > 0 ? tiers[tiers.length - 1]!.rank : 5;

    // The weekly circle league (ADR 0001): the student's circle, in their league tier
    const viewer = await this.studentRepo.findOne({ where: { id: studentId, mosqueId }, select: ["id", "circleId"] });
    const circleId = viewer?.circleId ?? null;
    // Reciters join at their recitation (and at the settlement), so this read writes nothing more
    const rows = await this.rankRows(
      this.dataSource.manager,
      await this.studentLeagueRepo
        .createQueryBuilder("sl")
        .innerJoinAndSelect("sl.student", "student")
        .where("sl.mosque_id = :mosqueId", { mosqueId })
        .andWhere("sl.week_start = :weekStart", { weekStart: myLeagueWithTier.weekStart })
        .andWhere("sl.tier_id = :tierId", { tierId: tier.id })
        .andWhere(circleId ? "student.circle_id = :circleId" : "student.circle_id IS NULL", { circleId })
        .getMany(),
      myLeagueWithTier.weekStart,
    );

    // The week before a season moves no one up: everyone starts the next week in the first league
    const seasonNext = await this.seasonStartsOn(this.dataSource.manager, mosqueId, this.weekEnd(myLeagueWithTier.weekStart));
    const promoted = seasonNext
      ? 0
      : promotionCount(
          rows.map((row) => row.weeklyXp),
          tier.promotionSlots,
          tier.rank >= maxRank,
        );
    const entries = rows.map(
      (row, index): Omit<LeagueLeaderboardEntry, "rank"> => ({
        id: row.student.id,
        name: row.student.name,
        currentLevel: row.student.currentLevel,
        activeTitle: row.student.activeTitle,
        activeAvatarFrame: row.student.activeAvatarFrame,
        weeklyXp: row.weeklyXp,
        promotionZone: index < promoted,
      }),
    );
    const { top, me } = leagueView(entries, studentId);

    return {
      leagueName: tier.name,
      leagueNameAr: tier.nameAr,
      leagueIcon: tier.icon,
      leagueRank: tier.rank,
      top,
      me,
      promotionCount: promoted,
    };
  }

  /**
   * Settles the league weeks that have ended, for every mosque or one: the
   * hourly run and an admin's run alike wait LEAGUE_SETTLE_GRACE_DAYS after a
   * week ends, so a Thursday or Friday session typed in late still counts.
   */
  async processWeeklyReset(mosqueId?: string): Promise<{ settledWeeks: number; processed: number }> {
    let settledWeeks = 0;
    let processed = 0;
    // A mosque whose week failed waits: its later weeks need that week's results
    const failedMosques = new Set<string>();
    // Again until nothing that ended is open: settling an overdue week opens the next one
    for (let pass = 0; pass < 20; pass++) {
      const open: Array<{ mosque_id: string; week_start: string }> = await this.dataSource.query(
        `SELECT DISTINCT sl.mosque_id, to_char(sl.week_start, 'YYYY-MM-DD') AS week_start
         FROM student_league sl JOIN mosque m ON m.id = sl.mosque_id
         WHERE sl.result IS NULL AND ($1::uuid IS NULL OR sl.mosque_id = $1)
         ORDER BY week_start`,
        [mosqueId ?? null],
      );
      let settledThisPass = 0;
      for (const week of open) {
        if (failedMosques.has(week.mosque_id)) continue;
        let rows = 0;
        try {
          const today = await mosqueToday(this.dataSource.manager, week.mosque_id);
          if (addDays(week.week_start, 7 + LEAGUE_SETTLE_GRACE_DAYS) > today) continue;
          rows = await this.settleWeek(week.mosque_id, week.week_start);
        } catch (error) {
          // An admin's run for their mosque says so; the hourly run goes on with the other mosques
          if (mosqueId) throw error;
          this.logger.error(`Settling league week ${week.week_start} of mosque ${week.mosque_id} failed${databaseDetail(error)}`, stackWithCauses(error));
          failedMosques.add(week.mosque_id);
          continue;
        }
        if (rows === 0) continue;
        processed += rows;
        settledWeeks++;
        settledThisPass++;
      }
      if (settledThisPass === 0) break;
    }
    return { settledWeeks, processed };
  }

  /** Settles one mosque's league week: places, who moves up, the podium's bonus. */
  private async settleWeek(mosqueId: string, weekStart: string): Promise<number> {
    const nextWeekStart = this.weekEnd(weekStart);
    const tiers = await this.leagueTierRepo.find({ order: { rank: "ASC" } });
    if (tiers.length === 0) {
      throw new NotFoundException("League tiers are not initialized");
    }
    const tierById = new Map(tiers.map((tier) => [tier.id, tier]));
    const tierByRank = new Map(tiers.map((tier) => [tier.rank, tier]));
    const maxRank = tiers[tiers.length - 1]!.rank;

    return this.dataSource.transaction(async (manager) => {
      // Locked, so a manual run and the hourly one can't settle the same week
      // twice, and nobody joins it while it settles
      await this.lockWeek(manager, mosqueId, weekStart);
      // Everyone who recited that week takes part, even with no row yet
      await this.joinOpenWeek(manager, await this.recitersWithoutRow(manager, mosqueId, weekStart), mosqueId, weekStart);
      const allRows = await manager
        .createQueryBuilder(StudentLeague, "sl")
        .leftJoinAndSelect("sl.student", "student")
        .where("sl.mosque_id = :mosqueId AND sl.week_start = :weekStart AND sl.result IS NULL", { mosqueId, weekStart })
        .orderBy("sl.created_at", "ASC")
        .setLock("pessimistic_write", undefined, ["sl"])
        .getMany();

      const settled: Array<{ id: string; weeklyXp: number; finalRank: number | null; result: "promoted" | "stayed"; seen: boolean }> = [];
      const nextWeek: Array<{ studentId: string; tierId: number }> = [];
      // A season starting next week starts everyone in the first league (ADR 0003)
      const freshStart = await this.seasonStartsOn(manager, mosqueId, nextWeekStart);
      const bonusByStudent = new Map<string, number>();

      // A removed student leaves the league, as on the live table (its inner
      // join), and so does a row whose league no longer exists: their week
      // closes with no place and no next week
      for (const row of allRows.filter((r) => !r.student || !tierById.has(r.tierId))) {
        settled.push({ id: row.id, weeklyXp: row.weeklyXp, finalRank: null, result: "stayed", seen: true });
      }

      // One table for each circle and league tier: the weekly circle league (ADR 0001)
      const tables = new Map<string, StudentLeague[]>();
      for (const row of allRows.filter((r) => r.student && tierById.has(r.tierId))) {
        const key = `${row.student.circleId ?? "none"}:${row.tierId}`;
        tables.set(key, [...(tables.get(key) ?? []), row]);
      }
      for (const tierRows of tables.values()) {
        const tier = tierById.get(tierRows[0]!.tierId)!;
        const rows = await this.rankRows(manager, tierRows, weekStart);
        const places = settleTable(
          rows.map((row) => row.weeklyXp),
          tier.promotionSlots,
          tier.rank >= maxRank,
        );
        rows.forEach((row, index) => {
          const { result, finalRank, podium, showResult } = places[index]!;
          settled.push({ id: row.id, weeklyXp: row.weeklyXp, finalRank, result, seen: !showResult });
          // The bonus goes to the podium the students saw
          if (podium && tier.xpBonus > 0) {
            bonusByStudent.set(row.studentId, (bonusByStudent.get(row.studentId) ?? 0) + tier.xpBonus);
          }
          const nextTier = freshStart
            ? tiers[0]!
            : result === "promoted" ? (tierByRank.get(Math.min(maxRank, tier.rank + 1)) ?? tier) : tier;
          nextWeek.push({ studentId: row.studentId, tierId: nextTier.id });
        });
      }

      if (settled.length > 0) {
        await manager.query(
          `UPDATE student_league sl
           SET weekly_xp = v.xp, final_rank = v.rank, result = v.result,
               result_seen_at = CASE WHEN v.seen THEN now() ELSE NULL END
           FROM unnest($1::uuid[], $2::int[], $3::int[], $4::varchar[], $5::boolean[]) AS v(id, xp, rank, result, seen)
           WHERE sl.id = v.id`,
          [
            settled.map((r) => r.id),
            settled.map((r) => r.weeklyXp),
            settled.map((r) => r.finalRank),
            settled.map((r) => r.result),
            settled.map((r) => r.seen),
          ],
        );
      }

      for (const [studentId, bonusXp] of bonusByStudent.entries()) {
        // Through awardXp so the bonus also raises the level and unlocks milestones
        await awardXp(manager, studentId, bonusXp);
      }

      if (nextWeek.length > 0) {
        // A row the student already opened for next week moves to the league they reach
        await manager.query(
          `INSERT INTO student_league (student_id, tier_id, week_start, weekly_xp, mosque_id)
           SELECT v.student_id, v.tier_id, $3, 0, $4 FROM unnest($1::uuid[], $2::int[]) AS v(student_id, tier_id)
           ON CONFLICT (student_id, week_start) DO UPDATE SET tier_id = EXCLUDED.tier_id
           WHERE student_league.result IS NULL`,
          [nextWeek.map((r) => r.studentId), nextWeek.map((r) => r.tierId), nextWeekStart, mosqueId],
        );
      }
      return allRows.length;
    });
  }

  async getLastWeekResult(
    studentId: string,
    mosqueId: string,
  ): Promise<LastWeekLeagueResultResponse | null> {
    const thisWeek = await this.thisWeek(mosqueId);
    const previousWeekStart = addDays(thisWeek, -7);

    const row = await this.studentLeagueRepo.findOne({
      where: {
        studentId,
        mosqueId,
        weekStart: previousWeekStart,
        result: IsNull(),
      },
    });

    if (row) {
      // If the previous week row is still open, reset was not processed yet.
      return null;
    }

    const lastWeek = await this.studentLeagueRepo.findOne({
      where: {
        studentId,
        mosqueId,
        weekStart: previousWeekStart,
        resultSeenAt: IsNull(),
      },
      relations: ["tier"],
      order: { createdAt: "DESC" },
    });

    if (!lastWeek || !lastWeek.result || !lastWeek.tier) {
      return null;
    }

    const tiers = await this.leagueTierRepo.find({ order: { rank: "ASC" } });
    const maxRank = tiers.length > 0 ? tiers[tiers.length - 1]!.rank : 5;
    const tierByRank = new Map(tiers.map((tier) => [tier.rank, tier]));

    // Moving down is gone (the students were put back), so only a promotion moves
    const result = lastWeek.result === "promoted" ? "promoted" : "stayed";
    // A season starting this week starts everyone in the first league (ADR 0003)
    const newSeason = await this.seasonStartsOn(this.dataSource.manager, mosqueId, thisWeek);
    const toRank = result === "promoted" ? Math.min(maxRank, lastWeek.tier.rank + 1) : lastWeek.tier.rank;
    const toTier = newSeason ? (tiers[0] ?? lastWeek.tier) : (tierByRank.get(toRank) ?? lastWeek.tier);

    return {
      result,
      newSeason,
      finalRank: lastWeek.finalRank,
      weeklyXp: lastWeek.weeklyXp,
      weekStart: lastWeek.weekStart,
      fromTier: {
        id: lastWeek.tier.id,
        rank: lastWeek.tier.rank,
        name: lastWeek.tier.name,
        nameAr: lastWeek.tier.nameAr,
        icon: lastWeek.tier.icon,
      },
      toTier: {
        id: toTier.id,
        rank: toTier.rank,
        name: toTier.name,
        nameAr: toTier.nameAr,
        icon: toTier.icon,
      },
    };
  }

  async markLastWeekResultSeen(studentId: string, mosqueId: string): Promise<{ success: true }> {
    const previousWeekStart = addDays(await this.thisWeek(mosqueId), -7);

    const row = await this.studentLeagueRepo.findOne({
      where: {
        studentId,
        mosqueId,
        weekStart: previousWeekStart,
        resultSeenAt: IsNull(),
      },
    });

    if (!row || !row.result) {
      return { success: true };
    }

    row.resultSeenAt = new Date();
    await this.studentLeagueRepo.save(row);

    return { success: true };
  }
}
