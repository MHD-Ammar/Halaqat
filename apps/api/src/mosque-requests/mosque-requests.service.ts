/**
 * Mosque Requests Service
 *
 * A mosque signs up from the web and waits for the platform owner's approval;
 * approving makes the mosque (with its starter settings) and its first admin.
 */

import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import * as bcrypt from "bcrypt";
import { Repository } from "typeorm";

import { CreateMosqueRequestDto } from "./dto/create-mosque-request.dto";
import { MosqueRequest, MosqueRequestStatus } from "./entities/mosque-request.entity";
import { UserRole } from "@halaqat/types";
import { normalizeEmail } from "../common/utils/email";
import { isUniqueViolation } from "../common/utils/unique-violation";
import { MosquesService } from "../mosques/mosques.service";
import { UsersService } from "../users/users.service";

const SALT_ROUNDS = 10;

@Injectable()
export class MosqueRequestsService {
  constructor(
    @InjectRepository(MosqueRequest)
    private readonly requestRepo: Repository<MosqueRequest>,
    private readonly mosquesService: MosquesService,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Save a new request. The answer is the same whatever the email, so the
   * public form can't be used to find out which emails have accounts: an
   * email that already has an account, or already waits, saves nothing.
   */
  async create(dto: CreateMosqueRequestDto): Promise<{ status: MosqueRequestStatus }> {
    const answer = { status: MosqueRequestStatus.PENDING };
    const email = normalizeEmail(dto.email);
    if (await this.usersService.isEmailTaken(email)) return answer;
    if (await this.requestRepo.exists({ where: { email, status: MosqueRequestStatus.PENDING } })) return answer;

    try {
      await this.requestRepo.save(
        this.requestRepo.create({
          mosqueName: dto.mosqueName.trim(),
          city: dto.city?.trim() || null,
          adminName: dto.adminName.trim(),
          email,
          phoneNumber: dto.phoneNumber.trim(),
          passwordHash: await bcrypt.hash(dto.password, SALT_ROUNDS),
          note: dto.note?.trim() || null,
        }),
      );
    } catch (error) {
      // The same email sent twice at once: the first one waits
      if (!isUniqueViolation(error, "mosque_request", "email")) throw error;
    }
    return answer;
  }

  /** Requests for the platform owner, waiting ones first, then the newest. */
  findAll(): Promise<MosqueRequest[]> {
    return this.requestRepo
      .createQueryBuilder("r")
      .orderBy("CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END", "ASC")
      .addOrderBy("r.created_at", "DESC")
      .take(200)
      .getMany();
  }

  /** Make the mosque and its first admin, all in one transaction. */
  async approve(id: string): Promise<MosqueRequest> {
    let approved: MosqueRequest | undefined;
    await this.mosquesService.create(await this.pendingName(id), async (manager, mosque) => {
      // Lock the request so two approvals can't both make a mosque
      const request = await manager
        .createQueryBuilder(MosqueRequest, "r")
        .addSelect("r.passwordHash")
        .where("r.id = :id", { id })
        .setLock("pessimistic_write")
        .getOne();
      if (!request) throw new NotFoundException("Request not found");
      if (request.status !== MosqueRequestStatus.PENDING || !request.passwordHash) {
        throw new BadRequestException("This request was already decided");
      }
      await this.usersService.create(
        {
          email: request.email,
          passwordHash: request.passwordHash,
          fullName: request.adminName,
          phoneNumber: request.phoneNumber,
          role: UserRole.ADMIN,
          mosqueId: mosque.id,
        },
        manager,
      );
      request.status = MosqueRequestStatus.APPROVED;
      request.decidedAt = new Date();
      request.mosqueId = mosque.id;
      request.passwordHash = null;
      approved = await manager.save(request);
    });
    return approved!;
  }

  /** Turn a request down; its password is dropped. */
  async reject(id: string): Promise<MosqueRequest> {
    return this.requestRepo.manager.transaction(async (manager) => {
      const request = await manager.findOne(MosqueRequest, { where: { id }, lock: { mode: "pessimistic_write" } });
      if (!request) throw new NotFoundException("Request not found");
      if (request.status !== MosqueRequestStatus.PENDING) {
        throw new BadRequestException("This request was already decided");
      }
      request.status = MosqueRequestStatus.REJECTED;
      request.decidedAt = new Date();
      request.passwordHash = null;
      return manager.save(request);
    });
  }

  /** The waiting request's mosque name, or the reason it can't be approved. */
  private async pendingName(id: string): Promise<string> {
    const request = await this.requestRepo.findOne({ where: { id } });
    if (!request) throw new NotFoundException("Request not found");
    if (request.status !== MosqueRequestStatus.PENDING) {
      throw new BadRequestException("This request was already decided");
    }
    return request.mosqueName;
  }
}
