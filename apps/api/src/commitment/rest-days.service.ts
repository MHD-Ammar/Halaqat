import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { MoreThanOrEqual, Repository } from "typeorm";

import { CreateRestDaysDto } from "./dto/create-rest-days.dto";
import { CircleRestDay } from "./entities/circle-rest-day.entity";
import { Circle } from "../circles/entities/circle.entity";
import { addDays, daysBetween, isRealDay, mosqueToday, weekStartOf } from "../common/utils/mosque-day";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { assertCallerOwnsCircle, SessionCaller } from "../sessions/session-access";

/** The longest run of rest days at a time */
export const MAX_REST_DAYS = 60;

/**
 * Rest days the teacher declares for a circle. A teacher works only on the
 * circles they teach; admins and supervisors on any circle of their mosque.
 * Weeks that have ended stay as they were, so rest days start this week or later.
 */
@Injectable()
export class RestDaysService {
  constructor(
    @InjectRepository(CircleRestDay)
    private readonly restRepo: Repository<CircleRestDay>,
    @InjectRepository(Circle)
    private readonly circleRepo: Repository<Circle>,
  ) {}

  private async circleFor(circleId: string, mosqueId: string, caller: SessionCaller): Promise<Circle> {
    const circle = await findInMosqueOrFail(this.circleRepo, circleId, mosqueId, "Circle");
    assertCallerOwnsCircle(caller, circle);
    return circle;
  }

  /**
   * The circle's rest days from the start of this week on, soonest first, and
   * the mosque's today, so the screen asks about the same days as the server.
   */
  async list(circleId: string, mosqueId: string, caller: SessionCaller): Promise<{ today: string; restDays: CircleRestDay[] }> {
    await this.circleFor(circleId, mosqueId, caller);
    const today = await mosqueToday(this.restRepo.manager, mosqueId);
    const restDays = await this.restRepo.find({
      where: { circleId, mosqueId, endDate: MoreThanOrEqual(weekStartOf(today)) },
      order: { startDate: "ASC" },
    });
    return { today, restDays };
  }

  async create(circleId: string, mosqueId: string, caller: SessionCaller, dto: CreateRestDaysDto): Promise<CircleRestDay> {
    await this.circleFor(circleId, mosqueId, caller);
    if (!isRealDay(dto.startDate) || !isRealDay(dto.endDate)) {
      throw new BadRequestException("Rest days must be real dates");
    }
    if (dto.endDate < dto.startDate) {
      throw new BadRequestException("The last rest day can't be before the first");
    }
    if (daysBetween(dto.startDate, dto.endDate) + 1 > MAX_REST_DAYS) {
      throw new BadRequestException(`Rest days can be up to ${MAX_REST_DAYS} days at a time`);
    }
    const today = await mosqueToday(this.restRepo.manager, mosqueId);
    if (dto.startDate < weekStartOf(today)) {
      throw new BadRequestException("Rest days start this week or later");
    }
    if (daysBetween(today, dto.startDate) > 365) {
      throw new BadRequestException("Rest days can be set up to a year ahead");
    }
    const reason = dto.reason?.trim() || null;
    // Rest days start this week or later, so no week already over changes and
    // the four-weeks badge needs no new check here
    return this.restRepo.save(
      this.restRepo.create({ circleId, mosqueId, startDate: dto.startDate, endDate: dto.endDate, reason, createdById: caller.id }),
    );
  }

  async remove(circleId: string, restDayId: string, mosqueId: string, caller: SessionCaller): Promise<void> {
    await this.circleFor(circleId, mosqueId, caller);
    const restDay = await this.restRepo.findOne({ where: { id: restDayId, circleId, mosqueId } });
    if (!restDay) throw new NotFoundException("Rest days not found");
    // A week that has ended keeps the rest days it had: a run that began
    // before this week only loses its days from this week on
    const weekStart = weekStartOf(await mosqueToday(this.restRepo.manager, mosqueId));
    if (restDay.endDate < weekStart) {
      throw new BadRequestException("Rest days in a week that has ended stay as they were");
    }
    if (restDay.startDate < weekStart) {
      await this.restRepo.update(restDay.id, { endDate: addDays(weekStart, -1) });
    } else {
      await this.restRepo.softRemove(restDay);
    }
  }
}
