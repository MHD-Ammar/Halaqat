/**
 * Teacher Quests Service
 *
 * Business logic for teacher-created circle-scoped quests.
 * Teachers can only manage quests within their assigned circle(s).
 */

import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { In, IsNull, Repository } from "typeorm";

import { Circle } from "../circles/entities/circle.entity";
import { writableFields } from "../common/utils/writable-fields";
import { Quest } from "../quests/entities/quest.entity";

@Injectable()
export class TeacherQuestsService {
  constructor(
    @InjectRepository(Quest)
    private readonly questRepo: Repository<Quest>,
    @InjectRepository(Circle)
    private readonly circleRepo: Repository<Circle>,
  ) {}

  /**
   * Get the circle IDs a teacher owns in their mosque
   */
  private async getTeacherCircleIds(teacherId: string, mosqueId: string): Promise<string[]> {
    // By name, like the profile, so the first circle is the web app's default
    const circles = await this.circleRepo.find({
      where: { teacherId, mosqueId },
      select: ["id"],
      order: { name: "ASC", id: "ASC" },
    });
    return circles.map((c) => c.id);
  }

  /**
   * Ensure the teacher owns the given circleId
   */
  private async ensureCircleOwnership(
    teacherId: string,
    mosqueId: string,
    circleId: string,
  ): Promise<void> {
    const circle = await this.circleRepo.findOne({
      where: { id: circleId, teacherId, mosqueId },
    });
    if (!circle) {
      throw new ForbiddenException(
        "You do not have access to this circle",
      );
    }
  }

  /**
   * List all quests created for the teacher's circle(s)
   */
  async getQuests(teacherId: string, mosqueId: string) {
    const circleIds = await this.getTeacherCircleIds(teacherId, mosqueId);
    if (circleIds.length === 0) return [];

    return this.questRepo.find({
      where: { circleId: In(circleIds) },
      order: { createdAt: "DESC" },
    });
  }

  /**
   * Create a new circle-scoped quest in the circle the teacher chose
   * (data.circleId), or their first circle when none was sent.
   */
  async createQuest(teacherId: string, mosqueId: string, data: Partial<Quest>) {
    const circleIds = await this.getTeacherCircleIds(teacherId, mosqueId);
    if (circleIds.length === 0) {
      throw new ForbiddenException("No circle assigned to you");
    }

    // Only one of the teacher's own circles in their mosque; any other id reads
    // as not found. The quest belongs to the mosque so it never shows up as a
    // platform default.
    const asked = typeof data.circleId === "string" ? data.circleId : undefined;
    if (asked && !circleIds.includes(asked)) throw new NotFoundException("Circle not found");
    const circleId = asked ?? circleIds[0]!;

    const quest = this.questRepo.create({
      ...writableFields(data, ["circle", "circleId"]),
      circleId,
      mosqueId,
      isActive: true,
    });
    return this.questRepo.save(quest);
  }

  /**
   * Update a circle-scoped quest (verify ownership first)
   */
  async updateQuest(teacherId: string, mosqueId: string, questId: string, data: Partial<Quest>) {
    // This mosque's quests and the shared platform ones, which are read-only
    const quest = await this.questRepo.findOne({ where: [{ id: questId, mosqueId }, { id: questId, mosqueId: IsNull() }] });
    if (!quest) throw new NotFoundException(`Quest with ID ${questId} not found`);
    if (!quest.circleId) {
      throw new ForbiddenException("Cannot edit global quests");
    }

    await this.ensureCircleOwnership(teacherId, mosqueId, quest.circleId);

    // circleId and the tenant stay as they are.
    Object.assign(quest, writableFields(data, ["circle", "circleId"]));
    return this.questRepo.save(quest);
  }

  /**
   * Delete a circle-scoped quest (verify ownership first)
   */
  async deleteQuest(teacherId: string, mosqueId: string, questId: string) {
    // This mosque's quests and the shared platform ones, which are read-only
    const quest = await this.questRepo.findOne({ where: [{ id: questId, mosqueId }, { id: questId, mosqueId: IsNull() }] });
    if (!quest) throw new NotFoundException(`Quest with ID ${questId} not found`);
    if (!quest.circleId) {
      throw new ForbiddenException("Cannot delete global quests");
    }

    await this.ensureCircleOwnership(teacherId, mosqueId, quest.circleId);

    const result = await this.questRepo.softDelete(questId);
    if (result.affected === 0) {
      throw new NotFoundException(`Quest with ID ${questId} not found`);
    }
  }
}
