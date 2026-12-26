/**
 * Points Service
 *
 * Business logic for managing points, including:
 * - Dynamic point calculation from rules (mosque-scoped)
 * - Teacher manual points with budget enforcement
 * - Custom reward rules management
 * - Point transactions ledger
 */

import { PointSourceType } from "@halaqat/types";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, Repository, MoreThanOrEqual } from "typeorm";

import { AddManualPointsDto } from "./dto/add-manual-points.dto";
import { AwardByRuleDto } from "./dto/award-by-rule.dto";
import { BulkUpdatePointRulesDto } from "./dto/bulk-update-point-rules.dto";
import { CreatePointRuleDto } from "./dto/create-point-rule.dto";
import { UpdatePointRuleDto } from "./dto/update-point-rule.dto";
import { PointRule } from "./entities/point-rule.entity";
import { PointTransaction } from "./entities/point-transaction.entity";
import { Mosque } from "../mosques/entities/mosque.entity";
import { assertCanReadStudent, loadStudentForSession, SessionCaller } from "../sessions/session-access";
import { Student } from "../students/entities/student.entity";

/**
 * Maximum manual points a teacher can award per session
 */
@Injectable()
export class PointsService {
  constructor(
    @InjectRepository(PointRule)
    private pointRuleRepository: Repository<PointRule>,
    @InjectRepository(PointTransaction)
    private transactionRepository: Repository<PointTransaction>,
    @InjectRepository(Student)
    private studentRepository: Repository<Student>,
  ) {}

  // ==================== POINT RULES ====================

  /**
   * Get all point rules for a specific mosque
   * @param mosqueId - The mosque ID to filter by
   */
  async findAllRules(mosqueId: string): Promise<PointRule[]> {
    return this.pointRuleRepository.find({
      where: { mosqueId },
      order: { isSystem: "DESC", key: "ASC" },
    });
  }

  /**
   * Get teacher-visible rules for a mosque (for Quick Reward menu)
   * @param mosqueId - The mosque ID to filter by
   */
  async findTeacherVisibleRules(mosqueId: string): Promise<PointRule[]> {
    return this.pointRuleRepository.find({
      where: { mosqueId, isVisibleToTeacher: true, isActive: true },
      order: { isSystem: "DESC", description: "ASC" },
    });
  }

  /**
   * Get a rule by ID
   * @param ruleId - The rule ID
   */
  async findRuleById(ruleId: number): Promise<PointRule | null> {
    return this.pointRuleRepository.findOne({
      where: { id: ruleId },
    });
  }

  /**
   * Get a point rule by key and mosque
   * @param key - The rule key
   * @param mosqueId - The mosque ID
   */
  async findRuleByKey(key: string, mosqueId: string): Promise<PointRule | null> {
    return this.pointRuleRepository.findOne({
      where: { key, mosqueId },
    });
  }

  /**
   * Create a custom reward rule
   * @param mosqueId - The mosque ID
   * @param dto - The rule data
   */
  async createCustomRule(mosqueId: string, dto: CreatePointRuleDto): Promise<PointRule> {
    // Generate a unique key from description (uppercase, underscores)
    const baseKey = `CUSTOM_${dto.description
      .toUpperCase()
      .replace(/[^\w\u0600-\u06FF]+/g, "_")
      .replace(/^_+|_+$/g, "")}`;
    
    // Check for uniqueness and append number if needed
    let key = baseKey;
    let counter = 1;
    while (await this.findRuleByKey(key, mosqueId)) {
      key = `${baseKey}_${counter}`;
      counter++;
    }

    const rule = this.pointRuleRepository.create({
      key,
      description: dto.description,
      points: dto.points,
      mosqueId,
      isActive: true,
      isSystem: false,
      isVisibleToTeacher: dto.isVisibleToTeacher ?? true,
      isCustomEntry: dto.isCustomEntry ?? false,
      maxCustomValue: dto.isCustomEntry ? dto.maxCustomValue : null,
    });

    return this.pointRuleRepository.save(rule);
  }

  /**
   * Delete a custom rule (non-system rules only)
   * @param ruleId - The rule ID
   * @param mosqueId - The mosque ID (for authorization)
   */
  async deleteCustomRule(ruleId: number, mosqueId: string): Promise<void> {
    const rule = await this.pointRuleRepository.findOne({
      where: { id: ruleId, mosqueId },
    });

    if (!rule) {
      throw new NotFoundException(`Rule with ID ${ruleId} not found`);
    }

    if (rule.isSystem) {
      throw new ForbiddenException("System rules cannot be deleted");
    }

    await this.pointRuleRepository.remove(rule);
  }

  /**
   * Update a point rule for a specific mosque
   * @param key - The rule key
   * @param mosqueId - The mosque ID
   * @param dto - The update data
   */
  async updateRule(key: string, mosqueId: string, dto: UpdatePointRuleDto): Promise<PointRule> {
    const rule = await this.pointRuleRepository.findOne({
      where: { key, mosqueId },
    });

    if (!rule) {
      throw new NotFoundException(`Point rule with key "${key}" not found for this mosque`);
    }

    Object.assign(rule, dto);
    return this.pointRuleRepository.save(rule);
  }

  /**
   * Bulk update multiple point rules for a mosque
   * @param mosqueId - The mosque ID
   * @param dto - The bulk update data
   */
  async bulkUpdateRules(mosqueId: string, dto: BulkUpdatePointRulesDto): Promise<PointRule[]> {
    const keys = dto.rules.map(r => r.key);
    if (keys.length === 0) return [];

    const rules = await this.pointRuleRepository
      .createQueryBuilder("rule")
      .where("rule.mosqueId = :mosqueId", { mosqueId })
      .andWhere("rule.key IN (:...keys)", { keys })
      .getMany();

    const updateMap = new Map(dto.rules.map(r => [r.key, r.points]));
    const rulesToSave: PointRule[] = [];

    for (const rule of rules) {
      const updatedPoints = updateMap.get(rule.key);
      if (updatedPoints !== undefined) {
        rule.points = updatedPoints;
        rulesToSave.push(rule);
      }
    }

    return this.pointRuleRepository.save(rulesToSave);
  }

  // ==================== POINT CALCULATION ====================

  /**
   * Calculate and award points based on a rule key
   * @param studentId - The student to award points to
   * @param ruleKey - The point rule key (e.g., RECITATION_EXCELLENT)
   * @param mosqueId - The mosque ID to get the rule value from
   * @param sessionId - The session during which points are awarded
   * @param reason - Optional custom reason (defaults to rule description)
   */
  async calculateAndAwardPoints(
    studentId: string,
    ruleKey: string,
    mosqueId: string,
    sessionId: string,
    reason?: string,
    multiplier: number = 1,
    manager: EntityManager = this.transactionRepository.manager,
  ): Promise<PointTransaction | null> {
    // Look up the rule for this specific mosque
    const rule = await manager.findOne(PointRule, { where: { key: ruleKey, mosqueId } });

    if (!rule || !rule.isActive || rule.points === 0) {
      return null; // No points to award
    }

    // Determine source type based on rule key
    let sourceType: PointSourceType;
    if (ruleKey.startsWith("ATTENDANCE")) {
      sourceType = PointSourceType.ATTENDANCE;
    } else if (ruleKey.startsWith("EXAM")) {
      sourceType = PointSourceType.EXAM;
    } else {
      sourceType = PointSourceType.RECITATION;
    }

    // Create transaction
    const transaction = manager.create(PointTransaction, {
      studentId,
      mosqueId,
      amount: multiplier * rule.points,
      reason: reason || rule.description,
      sourceType,
      sessionId,
    });

    await manager.save(transaction);

    // Update student's total points (use multiplied amount so reversals subtract correctly)
    await manager.increment(
      Student,
      { id: studentId },
      "totalPoints",
      multiplier * rule.points,
    );

    return transaction;
  }

  /**
   * Bulk calculate and award points for multiple students/rules
   */
  async calculateAndAwardPointsBulk(
    mosqueId: string,
    sessionId: string,
    awards: { studentId: string; ruleKey: string; reason?: string; multiplier?: number }[],
    manager: EntityManager = this.transactionRepository.manager,
  ): Promise<PointTransaction[]> {
    if (awards.length === 0) return [];

    const ruleKeys = [...new Set(awards.map((a) => a.ruleKey))];
    const rules = await manager
      .getRepository(PointRule)
      .createQueryBuilder("rule")
      .where("rule.mosqueId = :mosqueId", { mosqueId })
      .andWhere("rule.key IN (:...ruleKeys)", { ruleKeys })
      .getMany();

    const ruleMap = new Map(rules.map((r) => [r.key, r]));
    const transactionsToSave: PointTransaction[] = [];
    const studentPointsMap = new Map<string, number>();

    for (const award of awards) {
      const rule = ruleMap.get(award.ruleKey);
      if (!rule || !rule.isActive || rule.points === 0) continue;

      const multiplier = award.multiplier || 1;
      const points = multiplier * rule.points;

      if (points === 0) continue;

      let sourceType: PointSourceType;
      if (award.ruleKey.startsWith("ATTENDANCE")) {
        sourceType = PointSourceType.ATTENDANCE;
      } else if (award.ruleKey.startsWith("EXAM")) {
        sourceType = PointSourceType.EXAM;
      } else {
        sourceType = PointSourceType.RECITATION;
      }

      transactionsToSave.push(
        manager.create(PointTransaction, {
          studentId: award.studentId,
          mosqueId,
          amount: points,
          reason: award.reason || rule.description,
          sourceType,
          sessionId,
        }),
      );

      const currentTotal = studentPointsMap.get(award.studentId) || 0;
      studentPointsMap.set(award.studentId, currentTotal + points);
    }

    if (transactionsToSave.length > 0) {
      await manager.save(transactionsToSave);

      // Increment each student's points one after another: a transaction's
      // connection runs one query at a time.
      // Same order every time (by id), so two bulk awards can't deadlock.
      for (const [studentId, points] of [...studentPointsMap].sort(([a], [b]) => a.localeCompare(b))) {
        await manager.increment(Student, { id: studentId }, "totalPoints", points);
      }
    }

    return transactionsToSave;
  }

  /**
   * Award points by rule ID (for teacher Quick Reward)
   * Supports both fixed-value and variable-input rules
   * @param dto - Award data including ruleId and optional customAmount
   * @param caller - The staff member awarding points
   * @param mosqueId - The mosque ID (for authorization)
   */
  async awardPointsByRule(
    dto: AwardByRuleDto,
    caller: SessionCaller,
    mosqueId: string,
  ): Promise<PointTransaction> {
    const rule = await this.findRuleById(dto.ruleId);

    if (!rule || rule.mosqueId !== mosqueId) {
      throw new NotFoundException("Rule not found");
    }

    if (!rule.isActive) {
      throw new BadRequestException("This reward rule is not active");
    }

    // The student and session must belong to the caller's mosque, which also
    // guarantees the transaction's mosque_id matches the student's mosque.
    const student = await this.loadStudentForAward(dto.studentId, dto.sessionId, mosqueId, caller);

    // Determine the points to award
    let pointsToAward: number;
    if (rule.isCustomEntry) {
      // Variable-input rule: use the custom amount
      if (!dto.customAmount) {
        throw new BadRequestException("Custom amount is required for variable-input rules");
      }
      if (rule.maxCustomValue && dto.customAmount > rule.maxCustomValue) {
        throw new BadRequestException(
          `Points cannot exceed ${rule.maxCustomValue} for this rule`
        );
      }
      pointsToAward = dto.customAmount;
    } else {
      // Fixed-value rule: use the rule's default points
      pointsToAward = rule.points;
    }

    // mosque_id is taken from the verified student
    return this.saveBudgetedAward({
      studentId: dto.studentId,
      mosqueId: student.mosqueId,
      amount: pointsToAward,
      reason: rule.description,
      // A negative rule is a penalty; counting it as a reward would lower the weekly usage
      sourceType: pointsToAward >= 0 ? PointSourceType.MANUAL_REWARD : PointSourceType.MANUAL_PENALTY,
      sessionId: dto.sessionId,
      caller,
    });
  }

  // ==================== MANUAL POINTS ====================

  /**
   * Add manual points with budget enforcement
   * Teachers are limited to manualPointLimit per week
   */
  async addManualPoints(
    dto: AddManualPointsDto,
    caller: SessionCaller,
    mosqueId: string,
  ): Promise<PointTransaction> {
    // The student and session must belong to the caller's mosque
    await this.loadStudentForAward(dto.studentId, dto.sessionId, mosqueId, caller);

    return this.saveBudgetedAward({
      studentId: dto.studentId,
      mosqueId,
      amount: dto.amount,
      reason: dto.reason,
      sourceType: dto.amount >= 0 ? PointSourceType.MANUAL_REWARD : PointSourceType.MANUAL_PENALTY,
      sessionId: dto.sessionId,
      caller,
    });
  }

  /**
   * Saves a manual award and updates the student's total. A positive award is
   * checked against the mosque's weekly limit for the caller; an advisory lock
   * per caller makes the check-and-insert safe against parallel requests.
   */
  private saveBudgetedAward(award: {
    studentId: string;
    mosqueId: string;
    amount: number;
    reason: string;
    sourceType: PointSourceType;
    sessionId: string;
    caller: SessionCaller;
  }): Promise<PointTransaction> {
    const { caller, ...fields } = award;
    return this.transactionRepository.manager.transaction(async (manager) => {
      if (award.amount > 0) {
        await manager.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`manual-points:${caller.id}`]);
        const mosque = await manager.findOne(Mosque, { where: { id: award.mosqueId } });
        const limit = mosque?.manualPointLimit ?? 20;
        const currentUsage = await this.getTeacherWeeklyBudgetUsage(caller.id, award.mosqueId, manager);
        if (currentUsage + award.amount > limit) {
          throw new BadRequestException(
            `You have exceeded your weekly manual points limit. ` +
              `Limit: ${limit}, Used: ${currentUsage}, Requested: ${award.amount}`,
          );
        }
      }

      const transaction = await manager.save(
        manager.create(PointTransaction, { ...fields, awardedById: caller.id }),
      );
      await manager.increment(Student, { id: award.studentId }, "totalPoints", award.amount);
      return transaction;
    });
  }

  /**
   * Get teacher's manual points budget usage for the current week (Sunday-Saturday)
   */
  async getTeacherWeeklyBudgetUsage(
    teacherId: string,
    _mosqueId: string, // Not strictly used for filtering transactions, but good for context if needed later
    manager: EntityManager = this.transactionRepository.manager,
  ): Promise<number> {
    // Calculate start of week (Sunday 00:00:00)
    const now = new Date();
    const day = now.getDay(); // 0 (Sunday) to 6 (Saturday)
    const diff = now.getDate() - day; // adjust when day is sunday
    const startOfWeek = new Date(now.setDate(diff));
    startOfWeek.setHours(0, 0, 0, 0);

    const budgetTransactions = await manager.find(PointTransaction, {
      where: {
        awardedById: teacherId,
        createdAt: MoreThanOrEqual(startOfWeek),
        sourceType: PointSourceType.MANUAL_REWARD,
      },
    });


    const total = budgetTransactions.reduce(
      (sum, tx) => sum + tx.amount,
      0,
    );
    
    return total;


  }

  // ==================== POINT HISTORY ====================

  /**
   * Get point transaction history for a student
   */
  async getStudentHistory(
    studentId: string,
    mosqueId: string,
    caller: SessionCaller,
    limit: number = 50,
  ): Promise<PointTransaction[]> {
    // Another mosque's student is a 404, another teacher's student a 403
    await assertCanReadStudent(this.studentRepository.manager, studentId, mosqueId, caller);
    return this.transactionRepository.find({
      where: { studentId, mosqueId },
      relations: ["session"],
      order: { createdAt: "DESC" },
      take: limit,
    });
  }

  /**
   * Get student's total points
   */
  async getStudentTotalPoints(
    studentId: string,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<number> {
    // Another mosque's student is a 404, another teacher's student a 403
    const student = await assertCanReadStudent(this.studentRepository.manager, studentId, mosqueId, caller);
    return student.totalPoints || 0;
  }

  /**
   * Check that the caller may award points to this student in this session
   * (same mosque, teacher owns the circle, student in the circle), and return
   * the student.
   */
  private loadStudentForAward(
    studentId: string,
    sessionId: string,
    mosqueId: string,
    caller: SessionCaller,
  ): Promise<Pick<Student, "id" | "mosqueId" | "circleId">> {
    return loadStudentForSession(
      this.transactionRepository.manager,
      studentId,
      sessionId,
      mosqueId,
      caller,
      [],
    );
  }
}
