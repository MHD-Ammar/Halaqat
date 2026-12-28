import { AttendanceStatus, CircleChallengeMetric, RecitationType } from "@halaqat/types";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, LessThanOrEqual, MoreThanOrEqual, Repository } from "typeorm";

import { challengeDatesProblem, challengeProgress, WeekWork } from "./challenge-rules";
import { CreateCircleChallengeDto } from "./dto/create-circle-challenge.dto";
import { CircleChallenge } from "./entities/circle-challenge.entity";
import { Circle } from "../circles/entities/circle.entity";
import { isRealDay, mosqueToday, weekStartOf } from "../common/utils/mosque-day";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { assertCallerOwnsCircle, SessionCaller } from "../sessions/session-access";
import { Student } from "../students/entities/student.entity";

export interface ChallengeView {
  id: string;
  circleId: string;
  metric: CircleChallengeMetric;
  target: number;
  weeklyCap: number;
  startDate: string;
  endDate: string;
  reward: string | null;
  /** The circle's progress, each student's weeks capped */
  progress: number;
  /** The circle reached its goal */
  reached: boolean;
}

export interface StudentCircleGoal {
  today: string;
  /** The challenge running now, or null */
  current: (ChallengeView & { myWeek: number }) | null;
  /** Goals the student's circle reached while they took part: their badges */
  badges: ChallengeView[];
}

const ATTENDED = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];

/**
 * Circle challenges: staff set a goal for the whole circle; students see the
 * circle's progress and their own part this week. Progress is worked out from
 * the circle's sessions each time, so a corrected recitation shows at once.
 */
@Injectable()
export class CircleChallengeService {
  constructor(
    @InjectRepository(CircleChallenge)
    private readonly challengeRepo: Repository<CircleChallenge>,
    @InjectRepository(Circle)
    private readonly circleRepo: Repository<Circle>,
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
  ) {}

  private async circleFor(circleId: string, mosqueId: string, caller: SessionCaller): Promise<Circle> {
    const circle = await findInMosqueOrFail(this.circleRepo, circleId, mosqueId, "Circle");
    assertCallerOwnsCircle(caller, circle);
    return circle;
  }

  /** Each student's work per week during a challenge, from the circle's sessions. */
  /**
   * Each student's work per Saturday week for several challenges at once (two
   * queries however many challenges), keyed by challenge id.
   */
  private async weekWork(manager: EntityManager, challenges: CircleChallenge[]): Promise<Map<string, WeekWork[]>> {
    const byChallenge = new Map<string, WeekWork[]>(challenges.map((c) => [c.id, []]));
    if (challenges.length === 0) return byChallenge;
    const ids = challenges.map((c) => c.id);
    const week = `(s.date - ((extract(dow FROM s.date)::int + 1) % 7))`;
    const inChallenge = `JOIN session s ON s.circle_id = c.circle_id AND s.mosque_id = c.mosque_id
                           AND s.deleted_at IS NULL AND s.date BETWEEN c.start_date AND c.end_date`;
    const rows: Array<WeekWork & { challengeId: string }> = [
      ...(await manager.query(
        `SELECT c.id AS "challengeId", a.student_id AS "studentId", to_char(${week}, 'YYYY-MM-DD') AS "weekStart",
                count(DISTINCT s.date)::int AS amount
           FROM circle_challenge c ${inChallenge}
           JOIN attendance a ON a.session_id = s.id AND a.deleted_at IS NULL
                            AND a.status IN ('${AttendanceStatus.PRESENT}', '${AttendanceStatus.LATE}')
          WHERE c.id = ANY($1::uuid[]) AND c.metric = '${CircleChallengeMetric.ATTENDANCE}'
          GROUP BY 1, 2, 3`,
        [ids],
      )),
      // A page recited twice on one day counts once
      ...(await manager.query(
        `SELECT c.id AS "challengeId", r.student_id AS "studentId", to_char(${week}, 'YYYY-MM-DD') AS "weekStart",
                count(DISTINCT (s.date, r.page_number))::int AS amount
           FROM circle_challenge c ${inChallenge}
           JOIN recitation r ON r.session_id = s.id AND r.deleted_at IS NULL
                            AND r.type::text = CASE c.metric WHEN '${CircleChallengeMetric.REVIEW_PAGES}'
                                                 THEN '${RecitationType.REVIEW}' ELSE '${RecitationType.NEW_LESSON}' END
          WHERE c.id = ANY($1::uuid[]) AND c.metric <> '${CircleChallengeMetric.ATTENDANCE}'
          GROUP BY 1, 2, 3`,
        [ids],
      )),
    ];
    for (const { challengeId, ...w } of rows) byChallenge.get(challengeId)?.push(w);
    return byChallenge;
  }

  private view(c: CircleChallenge, progress: number): ChallengeView {
    return {
      id: c.id,
      circleId: c.circleId,
      metric: c.metric,
      target: c.target,
      weeklyCap: c.weeklyCap,
      startDate: c.startDate,
      endDate: c.endDate,
      reward: c.reward,
      progress,
      reached: progress >= c.target,
    };
  }

  private async withProgress(challenges: CircleChallenge[]): Promise<ChallengeView[]> {
    const work = await this.weekWork(this.challengeRepo.manager, challenges);
    return challenges.map((c) => this.view(c, challengeProgress(work.get(c.id) ?? [], c.weeklyCap).total));
  }

  /** The circle's challenges, the newest first (the last ten). */
  async list(circleId: string, mosqueId: string, caller: SessionCaller) {
    await this.circleFor(circleId, mosqueId, caller);
    const today = await mosqueToday(this.challengeRepo.manager, mosqueId);
    const challenges = await this.challengeRepo.find({ where: { circleId, mosqueId }, order: { startDate: "DESC" }, take: 10 });
    const students = await this.studentRepo.count({ where: { circleId, mosqueId } });
    return { today, students, challenges: await this.withProgress(challenges) };
  }

  async create(circleId: string, mosqueId: string, caller: SessionCaller, dto: CreateCircleChallengeDto): Promise<ChallengeView> {
    await this.circleFor(circleId, mosqueId, caller);
    if (!isRealDay(dto.startDate) || !isRealDay(dto.endDate)) {
      throw new BadRequestException("The challenge's dates must be real dates");
    }
    const today = await mosqueToday(this.challengeRepo.manager, mosqueId);
    const problem = challengeDatesProblem(dto.startDate, dto.endDate, today);
    if (problem) throw new BadRequestException(problem);

    // One challenge at a time per circle, so its students have one goal
    const saved = await this.challengeRepo.manager.transaction(async (manager) => {
      await manager.findOne(Circle, { where: { id: circleId }, lock: { mode: "pessimistic_write" } });
      const overlapping = await manager.exists(CircleChallenge, {
        where: { circleId, mosqueId, startDate: LessThanOrEqual(dto.endDate), endDate: MoreThanOrEqual(dto.startDate) },
      });
      if (overlapping) throw new ConflictException("The circle already has a challenge in these days");
      return manager.save(
        manager.create(CircleChallenge, {
          circleId,
          mosqueId,
          metric: dto.metric,
          target: dto.target,
          weeklyCap: dto.weeklyCap,
          startDate: dto.startDate,
          endDate: dto.endDate,
          reward: dto.reward?.trim() || null,
          createdById: caller.id,
        }),
      );
    });
    const [view] = await this.withProgress([saved]);
    return view as ChallengeView;
  }

  async remove(circleId: string, challengeId: string, mosqueId: string, caller: SessionCaller): Promise<void> {
    await this.circleFor(circleId, mosqueId, caller);
    const challenge = await this.challengeRepo.findOne({ where: { id: challengeId, circleId, mosqueId } });
    if (!challenge) throw new NotFoundException("Challenge not found");
    if (challenge.endDate < (await mosqueToday(this.challengeRepo.manager, mosqueId))) {
      throw new BadRequestException("A challenge that has ended stays as it was");
    }
    await this.challengeRepo.softRemove(challenge);
  }

  /** The student's circle goal now, their part this week, and the goals their circle reached. */
  async forStudent(studentId: string, mosqueId: string): Promise<StudentCircleGoal> {
    const manager = this.challengeRepo.manager;
    const student = await this.studentRepo.findOne({ where: { id: studentId, mosqueId }, select: ["id", "circleId"] });
    if (!student) throw new NotFoundException("Student not found");
    const today = await mosqueToday(manager, mosqueId);

    let current: StudentCircleGoal["current"] = null;
    if (student.circleId) {
      const running = await this.challengeRepo.findOne({
        where: { circleId: student.circleId, mosqueId, startDate: LessThanOrEqual(today), endDate: MoreThanOrEqual(today) },
      });
      if (running) {
        const work = (await this.weekWork(manager, [running])).get(running.id) ?? [];
        const thisWeek = weekStartOf(today);
        const mine = work.find((w) => w.studentId === studentId && w.weekStart === thisWeek)?.amount ?? 0;
        current = {
          ...this.view(running, challengeProgress(work, running.weeklyCap).total),
          myWeek: Math.min(mine, running.weeklyCap),
        };
      }
    }

    // Challenges of circles whose sessions the student attended while they ran
    const taken: CircleChallenge[] = await this.challengeRepo
      .createQueryBuilder("c")
      .where("c.mosque_id = :mosqueId", { mosqueId })
      .andWhere(
        `EXISTS (SELECT 1 FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
                  WHERE a.student_id = :studentId AND a.deleted_at IS NULL AND a.status IN (:...attended)
                    AND s.circle_id = c.circle_id AND s.date BETWEEN c.start_date AND c.end_date)`,
        { studentId, attended: ATTENDED },
      )
      .orderBy("c.end_date", "DESC")
      .getMany();
    // Every reached goal stays a badge, however many goals came after it
    const badges = (await this.withProgress(taken)).filter((c) => c.reached);
    return { today, current, badges };
  }
}
