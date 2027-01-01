import {
  type MosqueSeasons,
  seasonEndOf,
  seasonState,
  seasonsOverlap,
  type SeasonTally,
  type SeasonView,
  type SeasonWithTally,
  type StudentSeasons,
} from "@halaqat/types";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, Repository } from "typeorm";

import { CreateSeasonDto, UpdateSeasonDto } from "./dto/season.dto";
import { Season } from "./entities/season.entity";
import { seasonStartProblem, seasonWeek, showsEnding } from "./season-rules";
import { ATTENDED_SQL } from "../commitment/commitment-rules";
import { mosqueTimeZone, mosqueToday } from "../common/utils/mosque-day";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { LEAGUE_DAILY_CAP } from "../gamification/league-view";
import { Student } from "../students/entities/student.entity";

const NO_TALLY: SeasonTally = { points: 0, days: 0, pages: 0, badges: 0 };

/**
 * Seasons (ADR 0003): the mosque sets 8-week seasons; students see the one
 * running, its ending and their archive, counted from the record each time.
 */
@Injectable()
export class SeasonsService {
  constructor(
    @InjectRepository(Season)
    private readonly seasonRepo: Repository<Season>,
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
  ) {}

  private view(season: Season): SeasonView {
    return { id: season.id, name: season.name, story: season.story, startsOn: season.startsOn, endsOn: season.endsOn };
  }

  /** The mosque's seasons, the latest start first */
  async list(mosqueId: string): Promise<MosqueSeasons> {
    const today = await mosqueToday(this.seasonRepo.manager, mosqueId);
    const seasons = await this.seasonRepo.find({ where: { mosqueId }, order: { startsOn: "DESC" } });
    return { today, seasons: seasons.map((s) => this.view(s)) };
  }

  /** One season saved at a time per mosque, without holding up its other writes */
  private async lockSeasons(manager: EntityManager, mosqueId: string): Promise<void> {
    await manager.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`season:${mosqueId}`]);
  }

  /** Checks a start against today and the mosque's other seasons, inside the caller's lock */
  private async assertStartFits(manager: EntityManager, mosqueId: string, startsOn: string, exceptId?: string): Promise<void> {
    const problem = seasonStartProblem(startsOn, await mosqueToday(manager, mosqueId));
    if (problem) throw new BadRequestException(problem);
    const others = await manager.find(Season, { where: { mosqueId }, select: ["id", "startsOn"] });
    if (others.some((other) => other.id !== exceptId && seasonsOverlap(other.startsOn, startsOn))) {
      throw new ConflictException("The mosque already has a season in these weeks");
    }
  }

  async create(mosqueId: string, callerId: string, dto: CreateSeasonDto): Promise<SeasonView> {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException("A season needs a name");
    const saved = await this.seasonRepo.manager.transaction(async (manager) => {
      // Locked, so two seasons saved at once can't overlap (a lock that leaves the mosque's other writes alone)
      await this.lockSeasons(manager, mosqueId);
      await this.assertStartFits(manager, mosqueId, dto.startsOn);
      return manager.save(
        manager.create(Season, {
          mosqueId,
          name,
          story: dto.story?.trim() || null,
          startsOn: dto.startsOn,
          endsOn: seasonEndOf(dto.startsOn),
          createdById: callerId,
        }),
      );
    });
    return this.view(saved);
  }

  async update(id: string, mosqueId: string, dto: UpdateSeasonDto): Promise<SeasonView> {
    const saved = await this.seasonRepo.manager.transaction(async (manager) => {
      await this.lockSeasons(manager, mosqueId);
      const season = await findInMosqueOrFail(manager.getRepository(Season), id, mosqueId, "Season");
      // (a null clears the story; a name can't be cleared)
      if (dto.name !== undefined) {
        const name = (dto.name ?? "").trim();
        if (!name) throw new BadRequestException("A season needs a name");
        season.name = name;
      }
      if (dto.story !== undefined) season.story = dto.story?.trim() || null;
      if (dto.startsOn !== undefined && dto.startsOn !== null && dto.startsOn !== season.startsOn) {
        // Once it starts, its weeks stay as they were
        if (seasonState(season.startsOn, season.endsOn, await mosqueToday(manager, mosqueId)) !== "upcoming") {
          throw new BadRequestException("A season that has started keeps its dates");
        }
        await this.assertStartFits(manager, mosqueId, dto.startsOn, season.id);
        season.startsOn = dto.startsOn;
        season.endsOn = seasonEndOf(dto.startsOn);
      }
      return manager.save(season);
    });
    return this.view(saved);
  }

  async remove(id: string, mosqueId: string): Promise<void> {
    const season = await findInMosqueOrFail(this.seasonRepo, id, mosqueId, "Season");
    const today = await mosqueToday(this.seasonRepo.manager, mosqueId);
    if (seasonState(season.startsOn, season.endsOn, today) !== "upcoming") {
      throw new BadRequestException("A season that has started stays in the archive");
    }
    await this.seasonRepo.softRemove(season);
  }

  /**
   * What one student did in each season's days, from the record: league points
   * (each day capped as in the weekly league), days attended, pages recited and
   * badges earned. One query however many seasons.
   */
  private async tallies(manager: EntityManager, studentId: string, mosqueId: string, seasons: Season[]): Promise<Map<string, SeasonTally>> {
    if (seasons.length === 0) return new Map();
    const inSeason = `JOIN session s ON s.id = r.session_id AND s.deleted_at IS NULL AND s.mosque_id = se.mosque_id
                        AND s.date BETWEEN se.starts_on AND se.ends_on`;
    const rows: Array<{ id: string } & SeasonTally> = await manager.query(
      `SELECT se.id,
              (SELECT coalesce(sum(GREATEST(LEAST(d.xp, $3), 0)), 0)::int FROM (
                 SELECT sum(r.xp_awarded) AS xp FROM recitation r ${inSeason}
                  WHERE r.deleted_at IS NULL AND r.student_id = $1 GROUP BY s.date) d) AS points,
              (SELECT count(DISTINCT s.date)::int FROM attendance a
                 JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL AND s.mosque_id = se.mosque_id
                                AND s.date BETWEEN se.starts_on AND se.ends_on
                WHERE a.student_id = $1 AND a.deleted_at IS NULL AND a.status IN (${ATTENDED_SQL})) AS days,
              (SELECT count(DISTINCT (s.date, r.page_number))::int FROM recitation r ${inSeason}
                WHERE r.deleted_at IS NULL AND r.student_id = $1) AS pages,
              (SELECT count(*)::int FROM student_achievement sa
                 JOIN achievement ac ON ac.id = sa.achievement_id AND ac.deleted_at IS NULL
                WHERE sa.student_id = $1 AND sa.deleted_at IS NULL
                  AND (sa.unlocked_at AT TIME ZONE 'UTC' AT TIME ZONE $4)::date BETWEEN se.starts_on AND se.ends_on) AS badges
         FROM season se
        WHERE se.id = ANY($2::uuid[])`,
      [studentId, seasons.map((s) => s.id), LEAGUE_DAILY_CAP, await mosqueTimeZone(manager, mosqueId)],
    );
    return new Map(rows.map(({ id, ...tally }) => [id, tally]));
  }

  /** The student's season now, the ending of the last one, the next one and their archive */
  async forStudent(studentId: string, mosqueId: string): Promise<StudentSeasons> {
    const manager = this.seasonRepo.manager;
    const student = await this.studentRepo.exists({ where: { id: studentId, mosqueId } });
    if (!student) throw new NotFoundException("Student not found");
    const today = await mosqueToday(manager, mosqueId);
    const seasons = await this.seasonRepo.find({ where: { mosqueId }, order: { startsOn: "DESC" } });
    const running = seasons.find((s) => seasonState(s.startsOn, s.endsOn, today) === "running");
    const ended = seasons.filter((s) => seasonState(s.startsOn, s.endsOn, today) === "ended");
    const next = seasons.filter((s) => seasonState(s.startsOn, s.endsOn, today) === "upcoming").at(-1);

    const tallies = await this.tallies(manager, studentId, mosqueId, running ? [running, ...ended] : ended);
    const withTally = (season: Season): SeasonWithTally => ({ ...this.view(season), mine: tallies.get(season.id) ?? NO_TALLY });
    const tookPart = (tally: SeasonTally) => tally.points + tally.days + tally.pages + tally.badges > 0;
    const archive = ended.map(withTally).filter((season) => tookPart(season.mine));
    const last = ended[0];

    return {
      today,
      current: running ? { ...withTally(running), week: seasonWeek(running.startsOn, today) } : null,
      // The ending shows to everyone who took part, for a week after
      ending: last && showsEnding(last.endsOn, today) ? (archive.find((s) => s.id === last.id) ?? null) : null,
      next: next ? this.view(next) : null,
      archive,
    };
  }
}
