/**
 * Mosques Service
 *
 * Handles mosque lookup and validation for multi-tenancy.
 */

import { randomInt } from "crypto";

import { ExamRules, examRulesOf } from "@halaqat/types";
import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { EntityManager, Repository } from "typeorm";


import { Mosque } from "./entities/mosque.entity";
import { applyMosqueDefaults, ensurePlatformDefaults } from "./mosque-defaults";
import { isUniqueViolation } from "../common/utils/unique-violation";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I

@Injectable()
export class MosquesService {
  constructor(
    @InjectRepository(Mosque)
    private mosqueRepository: Repository<Mosque>,
  ) {}

  /**
   * Find a mosque by its invite code
   * @param code - The 6-character invite code
   * @returns The mosque if found
   * @throws NotFoundException if code is invalid
   */
  async findByCode(code: string): Promise<Mosque> {
    const mosque = await this.mosqueRepository.findOne({
      where: { code },
    });

    if (!mosque) {
      throw new NotFoundException("Invalid invite code");
    }

    return mosque;
  }

  /**
   * Find a mosque by ID
   */
  async findById(id: string): Promise<Mosque | null> {
    return this.mosqueRepository.findOne({
      where: { id },
    });
  }

  /**
   * Get all mosques
   */
  async findAll(): Promise<Mosque[]> {
    return this.mosqueRepository.find({
      order: { name: "ASC" },
    });
  }

  /** The mosque's exam rules, with the defaults for anything it didn't set. */
  async examRules(id: string): Promise<ExamRules> {
    const mosque = await this.mosqueRepository.findOne({ where: { id }, select: { id: true, examRules: true } });
    if (!mosque) throw new NotFoundException("Mosque not found");
    return examRulesOf(mosque.examRules);
  }

  /** Set the mosque's exam rules; exams already finished keep their scores. */
  async setExamRules(id: string, rules: ExamRules): Promise<ExamRules> {
    const result = await this.mosqueRepository.update({ id }, { examRules: rules });
    if (!result.affected) throw new NotFoundException("Mosque not found");
    return examRulesOf(rules);
  }

  /**
   * Update a mosque by ID
   * @param id - The mosque ID
   * @param dto - The update data
   * @returns The updated mosque
   */
  async updateMosque(
    id: string,
    dto: { name: string; manualPointLimit?: number; recallAim?: number },
  ): Promise<Mosque> {
    const mosque = await this.mosqueRepository.findOne({
      where: { id },
    });

    if (!mosque) {
      throw new NotFoundException("Mosque not found");
    }

    mosque.name = dto.name;
    if (dto.manualPointLimit !== undefined) {
      mosque.manualPointLimit = dto.manualPointLimit;
    }
    if (dto.recallAim !== undefined) {
      mosque.recallAim = dto.recallAim;
    }
    
    return this.mosqueRepository.save(mosque);
  }

  /**
   * Create a mosque with a fresh invite code and its starter defaults (point
   * rules, store) in one transaction. `alsoInside` runs in the same transaction
   * (for example to add the first admin), so if it fails no mosque is left.
   */
  async create(
    name: string,
    alsoInside?: (manager: EntityManager, mosque: Mosque) => Promise<void>,
  ): Promise<Mosque> {
    // A random code can clash with an existing one (unique index): try a new one.
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.mosqueRepository.manager.transaction(async (manager) => {
          const mosque = await manager.save(manager.create(Mosque, { name, code: randomMosqueCode() }));
          await ensurePlatformDefaults(manager);
          await applyMosqueDefaults(manager, mosque.id);
          if (alsoInside) await alsoInside(manager, mosque);
          return manager.findOneByOrFail(Mosque, { id: mosque.id });
        });
      } catch (error) {
        if (attempt >= 10 || !isMosqueCodeClash(error)) throw error;
      }
    }
  }
}

function randomMosqueCode(): string {
  return Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");
}

function isMosqueCodeClash(error: unknown): boolean {
  return isUniqueViolation(error, "mosque", "code");
}
