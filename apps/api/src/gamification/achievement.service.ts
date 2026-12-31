import { QuestCategory } from "@halaqat/types";
import { BeforeApplicationShutdown, Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { CannotExecuteNotConnectedError, Repository, EntityManager, IsNull } from "typeorm";

import { Achievement, AchievementCriteriaType } from "./entities/achievement.entity";
import { StudentAchievement } from "./entities/student-achievement.entity";
import { CommitmentService } from "../commitment/commitment.service";
import { databaseDetail, isInstance, safely, stackWithCauses } from "../common/utils/error-log";
import { MemoryService } from "../memory/memory.service";
import { QuestCompletion } from "../quests/entities/quest-completion.entity";
import { Student } from "../students/entities/student.entity";

@Injectable()
export class AchievementService implements BeforeApplicationShutdown {
  constructor(
    @InjectRepository(Achievement)
    private achievementRepo: Repository<Achievement>,
    @InjectRepository(StudentAchievement)
    private studentAchievementRepo: Repository<StudentAchievement>,
    @InjectRepository(Student)
    private studentRepo: Repository<Student>,
    @InjectRepository(QuestCompletion)
    private questCompletionRepo: Repository<QuestCompletion>,
    private readonly memoryService: MemoryService,
    private readonly commitmentService: CommitmentService,
  ) {}

  private readonly logger = new Logger(AchievementService.name);

  /**
   * Unlocks the badges a teacher's record may have just earned (a juz held, a
   * week kept, a comeback), after that record is saved. Callers don't wait for
   * it, so the teacher's save stays quick; a failure never undoes the record,
   * and the achievements page checks again anyway. Each student's check runs
   * on its own, so one failing never stops the others.
   */
  unlockAfterRecord(studentIds: string[], realTypes: AchievementCriteriaType[]): void {
    if (this.closing) return;
    // Waiting checks are merged per student, so quick saves in a row add
    // nothing twice, and a few run at once, so they never take the
    // connections the teacher's next screen needs
    for (const studentId of new Set(studentIds)) {
      const kinds = this.waiting.get(studentId) ?? new Set<AchievementCriteriaType>();
      realTypes.forEach((type) => kinds.add(type));
      this.waiting.set(studentId, kinds);
    }
    while (this.workers < AchievementService.WORKERS && this.nextWaiting() !== undefined) {
      this.workers += 1;
      void this.work();
    }
  }

  /** Badge checks waiting after records: each student once, with the kinds to check */
  private readonly waiting = new Map<string, Set<AchievementCriteriaType>>();
  /** The students being checked now: a new record for one waits for that check to end */
  private readonly running = new Set<string>();
  private workers = 0;
  private closing = false;
  private drained: (() => void) | null = null;
  private static readonly WORKERS = 3;
  private static readonly SLOW_CHECK_MS = 30_000;

  /** The first waiting student who isn't being checked now */
  private nextWaiting(): string | undefined {
    for (const studentId of this.waiting.keys()) if (!this.running.has(studentId)) return studentId;
    return undefined;
  }

  /** Takes waiting checks one by one until none is left */
  private async work(): Promise<void> {
    try {
      for (let studentId = this.nextWaiting(); studentId !== undefined && !this.closing; studentId = this.nextWaiting()) {
        const kinds = [...this.waiting.get(studentId)!];
        this.waiting.delete(studentId);
        this.running.add(studentId);
        try {
          await this.unlockOne(studentId, kinds);
        } finally {
          this.running.delete(studentId);
        }
      }
    } finally {
      this.workers -= 1;
      if (this.workers === 0) this.drained?.();
    }
  }

  /**
   * One student's check. A slow one keeps its place (so no more than WORKERS
   * use the database at once) and is logged once it passes SLOW_CHECK_MS. A
   * query that never gets an answer (a lost link) keeps its place until the
   * API restarts: limits on the database side are for when the app goes live.
   */
  private async unlockOne(studentId: string, realTypes: AchievementCriteriaType[]): Promise<void> {
    const slow = setTimeout(
      () => this.logger.warn(`Checking badges for ${studentId} is still running after ${AchievementService.SLOW_CHECK_MS} ms`),
      AchievementService.SLOW_CHECK_MS,
    );
    slow.unref();
    try {
      // Only the kinds this record can change: an XP or quest badge waits for the
      // student's next quest or reward, which shows it with its celebration
      await this.evaluateAchievements(studentId, undefined, new Map(), realTypes, true);
    } catch (error) {
      if (!this.closedUnder(error)) {
        this.logger.error(`Checking badges after a record failed for ${studentId}${databaseDetail(error)}`, stackWithCauses(error));
      }
    } finally {
      clearTimeout(slow);
    }
  }

  /**
   * Whether an error only says that the database closed under a check while
   * the app is stopping: that isn't a failure. Any other error is logged.
   */
  private closedUnder(error: unknown): boolean {
    if (!this.closing) return false;
    if (isInstance(error, CannotExecuteNotConnectedError)) return true;
    const message = safely(() => (isInstance(error, Error) ? String(error.message) : "")) ?? "";
    return /pool after calling end|^Connection terminated$|database is not established|^Driver not Connected$|Client was closed and is not queryable/.test(message);
  }

  /**
   * Before the database closes: stop taking checks, and wait up to 5 s for the
   * running ones. A check still running after that is cut off when the
   * database closes (its error isn't logged), and the student's achievements
   * page checks again.
   */
  async beforeApplicationShutdown(): Promise<void> {
    this.closing = true;
    this.waiting.clear();
    if (this.workers === 0) return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 5_000);
      timer.unref();
      this.drained = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }

  /** Badges that only real achievements bring (reference study, part 5) */
  private static readonly REAL: AchievementCriteriaType[] = [
    AchievementCriteriaType.JUZ_HELD,
    AchievementCriteriaType.COMMITMENT_WEEKS,
    AchievementCriteriaType.COMEBACKS,
  ];

  /**
   * How far a student is toward a real-achievement badge, read from what the
   * teacher and the examiner recorded: juz' held firmly, weeks kept, comebacks.
   * Null when the record couldn't be read (kept too, so a page reads it once).
   */
  private async realProgress(
    type: AchievementCriteriaType,
    student: Student,
    cache: Map<AchievementCriteriaType, number | null>,
  ): Promise<number | null> {
    const known = cache.get(type);
    if (known !== undefined) return known;
    let value = 0;
    try {
      if (type === AchievementCriteriaType.JUZ_HELD) {
        value = await this.memoryService.heldJuz(student.id);
      } else if (type === AchievementCriteriaType.COMMITMENT_WEEKS) {
        value = await this.commitmentService.keptWeeks(student.id, student.mosqueId);
      } else if (type === AchievementCriteriaType.COMEBACKS) {
        value = await this.commitmentService.settledComebacks(student.id, student.mosqueId);
      }
    } catch (error) {
      // One reader failing never takes the whole achievements page down
      if (!this.closedUnder(error)) this.logger.error(`Reading ${type} for ${student.id} failed${databaseDetail(error)}`, stackWithCauses(error));
      cache.set(type, null);
      return null;
    }
    cache.set(type, value);
    return value;
  }

  /**
   * Unlocks the badges a student has reached. Inside another transaction (a
   * quest, a milestone: `manager` given) the real-achievement badges wait,
   * since they read the whole record; they are checked after a teacher's
   * record and on the achievements page.
   */
  async evaluateAchievements(
    studentId: string,
    manager?: EntityManager,
    realCache = new Map<AchievementCriteriaType, number | null>(),
    /** The real-achievement kinds a record can change; all of them when left out */
    realTypes: AchievementCriteriaType[] = AchievementService.REAL,
    /** Check those kinds alone (after a teacher's record) */
    onlyReal = false,
  ): Promise<Achievement[]> {
    const achRepo = manager ? manager.getRepository(Achievement) : this.achievementRepo;
    const studentAchRepo = manager ? manager.getRepository(StudentAchievement) : this.studentAchievementRepo;
    const studRepo = manager ? manager.getRepository(Student) : this.studentRepo;
    const questCompRepo = manager ? manager.getRepository(QuestCompletion) : this.questCompletionRepo;

    const student = await studRepo.findOne({ where: { id: studentId } });
    if (!student) return [];

    // Tenant-aware: platform defaults (mosque_id IS NULL) + this mosque's achievements.
    const allAchievements = await achRepo.find({
      where: [{ mosqueId: IsNull() }, { mosqueId: student.mosqueId }],
    });
    if (!allAchievements.length) return [];

    const existingStudentAchievements = await studentAchRepo.find({ where: { studentId } });
    const unlockedIds = new Set(existingStudentAchievements.map(sa => sa.achievementId));

    const lockedAchievements = allAchievements.filter(a => !unlockedIds.has(a.id));
    if (!lockedAchievements.length) return [];

    const totalQuestsCountCache: Record<string, number> = {};
    const getQuestCount = async (category: QuestCategory | null) => {
      if (!category) return 0;
      if (totalQuestsCountCache[category] !== undefined) return totalQuestsCountCache[category];
      
      const count = await questCompRepo
        .createQueryBuilder("qc")
        .innerJoin("quest", "q", "qc.quest_id = q.id")
        .where("qc.student_id = :studentId", { studentId })
        .andWhere("q.category = :category", { category })
        .getCount();

      totalQuestsCountCache[category] = count;
      return count;
    };

    const newUnlockedAchievements: Achievement[] = [];

    for (const achievement of lockedAchievements) {
      let conditionMet = false;

      if (AchievementService.REAL.includes(achievement.criteriaType)) {
        if (manager || !realTypes.includes(achievement.criteriaType)) continue;
        const progress = await this.realProgress(achievement.criteriaType, student, realCache);
        conditionMet = progress !== null && progress >= achievement.criteriaTarget;
      } else if (onlyReal) {
        continue;
      }

      switch (achievement.criteriaType) {
        case AchievementCriteriaType.TOTAL_XP:
          conditionMet = student.earnedXp >= achievement.criteriaTarget;
          break;
        case AchievementCriteriaType.TOTAL_QUESTS_CATEGORY:
          if (achievement.criteriaCategory) {
            const count = await getQuestCount(achievement.criteriaCategory);
            conditionMet = count >= achievement.criteriaTarget;
          }
          break;
      }

      if (conditionMet) {
        newUnlockedAchievements.push(achievement);
      }
    }

    if (newUnlockedAchievements.length === 0) return [];
    // A badge checked twice at once is saved once; only those saved now count as new
    const inserted = await studentAchRepo
      .createQueryBuilder()
      .insert()
      .into(StudentAchievement)
      .values(newUnlockedAchievements.map((a) => ({ studentId, achievementId: a.id, unlockedAt: new Date() })))
      .orIgnore()
      .returning(["achievementId"])
      .execute();
    const savedIds = new Set((inserted.raw as Array<{ achievement_id: string }>).map((row) => row.achievement_id));
    return newUnlockedAchievements.filter((a) => savedIds.has(a.id));

  }

  private async getProgressForAchievement(
    achievement: Achievement,
    studentId: string,
    student: Student | null,
    totalQuestsCountCache: Record<string, number>,
    realCache: Map<AchievementCriteriaType, number | null>,
  ): Promise<number | null> {
    if (student && AchievementService.REAL.includes(achievement.criteriaType)) {
      return this.realProgress(achievement.criteriaType, student, realCache);
    }
    switch (achievement.criteriaType) {
      case AchievementCriteriaType.TOTAL_XP:
        return student?.earnedXp ?? 0;
      case AchievementCriteriaType.TOTAL_QUESTS_CATEGORY: {
        if (!achievement.criteriaCategory) return 0;
        if (totalQuestsCountCache[achievement.criteriaCategory] !== undefined) {
          return totalQuestsCountCache[achievement.criteriaCategory] ?? 0;
        }
        const count = await this.questCompletionRepo
          .createQueryBuilder("qc")
          .innerJoin("quest", "q", "qc.quest_id = q.id")
          .where("qc.student_id = :studentId", { studentId })
          .andWhere("q.category = :category", { category: achievement.criteriaCategory })
          .getCount();
        totalQuestsCountCache[achievement.criteriaCategory] = count;
        return count;
      }
    }
    return 0;
  }

  /**
   * The badges an XP gain outside a quest reached (a review at home, an XP
   * boost), checked after that gain is saved: a failed check is logged and
   * gives none, so the gain itself still answers as saved. The
   * real-achievement badges wait for a teacher's record, as after a quest.
   */
  async badgesAfterXp(studentId: string): Promise<Achievement[]> {
    try {
      return await this.achievementRepo.manager.transaction((manager) => this.evaluateAchievements(studentId, manager));
    } catch (error) {
      if (!this.closedUnder(error)) {
        this.logger.error(`Checking badges after XP failed for ${studentId}${databaseDetail(error)}`, stackWithCauses(error));
      }
      return [];
    }
  }

  async getStudentAchievements(studentId: string) {
    // A real achievement may have come since (a juz held, a week kept): unlock it
    // first, sharing what it reads with the progress below
    const realCache = new Map<AchievementCriteriaType, number | null>();
    try {
      // Every kind: an XP badge reached through a teacher's recitations has no
      // quest to unlock it, and the page marks a badge earned here as new
      await this.evaluateAchievements(studentId, undefined, realCache);
    } catch (error) {
      if (!this.closedUnder(error)) {
        this.logger.error(`Checking badges on the achievements page failed for ${studentId}${databaseDetail(error)}`, stackWithCauses(error));
      }
    }
    const student = await this.studentRepo.findOne({ where: { id: studentId } });

    // Tenant-aware: platform defaults (mosque_id IS NULL) + this mosque's achievements.
    const allAchievements = await this.achievementRepo.find({
      where: student
        ? [{ mosqueId: IsNull() }, { mosqueId: student.mosqueId }]
        : { mosqueId: IsNull() },
      order: { title: "ASC" },
    });
    const studentAchievements = await this.studentAchievementRepo.find({ where: { studentId } });

    const unlockedMap = new Map();
    for (const sa of studentAchievements) {
      unlockedMap.set(sa.achievementId, sa.unlockedAt);
    }
    const totalQuestsCountCache: Record<string, number> = {};
    const results = [];

    for (const a of allAchievements) {
      const isUnlocked = unlockedMap.has(a.id);
      // The daily streak is gone (ADR 0002): a streak badge shows only if it was earned
      if (!isUnlocked && a.criteriaType === AchievementCriteriaType.STREAK_DAYS) continue;
      /** Null when the record couldn't be read: the page hides the progress line */
      let currentProgress: number | null = 0;
      let progressPercent = 0;

      if (isUnlocked) {
        currentProgress = a.criteriaTarget;
        progressPercent = 100;
      } else {
        currentProgress = await this.getProgressForAchievement(a, studentId, student, totalQuestsCountCache, realCache);
        
        if (a.criteriaTarget <= 0) {
          progressPercent = 100;
        } else if (currentProgress !== null) {
          progressPercent = Math.min(Math.round((currentProgress / a.criteriaTarget) * 100), 100);
        }
      }

      results.push({
        ...a,
        isUnlocked,
        unlockedAt: unlockedMap.get(a.id) || null,
        currentProgress,
        progressPercent,
      });
    }

    return results;
  }
}

