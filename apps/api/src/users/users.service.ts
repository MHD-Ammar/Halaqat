/**
 * Users Service
 *
 * Handles user CRUD operations with secure password hashing.
 */

import { UserRole } from "@halaqat/types";
import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import * as bcrypt from "bcrypt";
import { EntityManager, Repository, Not } from "typeorm";

import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import { User } from "./entities/user.entity";
import { normalizeEmail } from "../common/utils/email";
import { paginated, PaginatedResult } from "../common/utils/paginated";
import { isUniqueViolation } from "../common/utils/unique-violation";

const SALT_ROUNDS = 10;

/** A new user whose password was already hashed when it was given. */
export type PrehashedUser = Omit<CreateUserDto, "password"> & { passwordHash: string };

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  /**
   * Find a user by email address
   */
  async findByEmail(email: string): Promise<User | null> {
    // Stored emails are normalized, so "Admin@X.com" finds admin@x.com
    return this.userRepository.findOne({ where: { email: normalizeEmail(email) } });
  }

  /**
   * Find a user by their UUID
   */
  async findById(id: string): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  /**
   * Find user profile with relations (circles, by name: the first one is the
   * teacher's default circle in the web app and for new quests)
   */
  async findProfile(id: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { id },
      relations: ["circles", "mosque"],
      order: { circles: { name: "ASC", id: "ASC" } },
    });
  }

  /**
   * Create a new user with hashed password, in `manager`'s transaction when given
   * @throws ConflictException if email already exists
   */
  async create(dto: CreateUserDto | PrehashedUser, manager: EntityManager = this.userRepository.manager): Promise<User> {
    // Check if user already exists
    const email = normalizeEmail(dto.email);
    if (await this.emailTaken(manager, email)) {
      throw new ConflictException("Email already registered");
    }

    // Hash the password, unless it was hashed when it was given (a mosque request)
    const hashedPassword = "passwordHash" in dto ? dto.passwordHash : await bcrypt.hash(dto.password, SALT_ROUNDS);

    // Create and save user
    const user = manager.create(User, {
      email,
      password: hashedPassword,
      fullName: dto.fullName,
      phoneNumber: dto.phoneNumber,
      role: dto.role, // Defaults to TEACHER via entity
      mosqueId: dto.mosqueId ?? null,
    });

    // Two sign-ups at once can both pass the check: the unique index decides
    return manager.save(user).catch((err: unknown) => {
      throw isUniqueViolation(err, "user", "email") ? new ConflictException("Email already registered") : err;
    });
  }

  /**
   * Find all users with optional role and mosque filter
   * @param role - Optional role to filter by
   * @param mosqueId - Optional mosque ID to filter by
   * @returns Array of users (without password)
   */
  async findAll(
    page: number,
    limit: number,
    role: string | undefined,
    mosqueId: string,
  ): Promise<PaginatedResult<User>> {
    const skip = (page - 1) * limit;

    const query = this.userRepository
      .createQueryBuilder("user")
      .select([
        "user.id",
        "user.email",
        "user.fullName",
        "user.phoneNumber",
        "user.role",
        "user.createdAt",
        "user.mosqueId",
      ])
      .orderBy("user.fullName", "ASC")
      .skip(skip)
      .take(limit);

    if (role) {
      query.andWhere("user.role = :role", { role });
    }

    query.andWhere("user.mosqueId = :mosqueId", { mosqueId });

    const [data, total] = await query.getManyAndCount();

    return paginated(data, total, page, limit);
  }

  /** Whether an account (removed ones too) already has this email, in any letter case. */
  async isEmailTaken(email: string): Promise<boolean> {
    return this.emailTaken(this.userRepository.manager, normalizeEmail(email));
  }

  /**
   * Whether another account (a removed one too, since the email stays unique
   * in the database) already has this normalized email.
   */
  private emailTaken(manager: EntityManager, email: string, exceptUserId?: string): Promise<boolean> {
    return manager.exists(User, {
      where: { email, ...(exceptUserId ? { id: Not(exceptUserId) } : {}) },
      withDeleted: true,
    });
  }

  /**
   * Finds a user of the given mosque, or throws 404. Admin actions on other
   * accounts go through this so they can never reach another mosque's users.
   */
  private async findInMosqueOrFail(userId: string, mosqueId: string, manager = this.userRepository.manager): Promise<User> {
    const user = await manager.findOne(User, { where: { id: userId, mosqueId } });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user;
  }

  /**
   * Update user profile (name, phone)
   */
  async updateProfile(
    userId: string,
    updates: { fullName?: string; phoneNumber?: string },
  ): Promise<User> {
    const user = await this.findById(userId);
    if (!user) {
      throw new NotFoundException("User not found");
    }

    if (updates.fullName) {
      user.fullName = updates.fullName;
    }
    if (updates.phoneNumber) {
      user.phoneNumber = updates.phoneNumber;
    }

    return this.userRepository.save(user);
  }

  /**
   * Change user password
   * @throws BadRequestException if current password is incorrect
   */
  async changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id: userId } });
    if (!user) {
      throw new NotFoundException("User not found");
    }

    // Verify current password
    const isCurrentPasswordValid = await bcrypt.compare(
      currentPassword,
      user.password,
    );
    if (!isCurrentPasswordValid) {
      throw new BadRequestException("Current password is incorrect");
    }

    // Hash new password and save
    user.password = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await this.userRepository.save(user);
  }

  /**
   * Reset user password (Admin only)
   * Does not require current password
   */
  async adminResetPassword(userId: string, mosqueId: string, newPassword: string): Promise<void> {
    const user = await this.findInMosqueOrFail(userId, mosqueId);

    user.password = await bcrypt.hash(newPassword, SALT_ROUNDS);
    await this.userRepository.save(user);
  }

  /**
   * Update user (Admin only)
   * Updates fullName, email, phoneNumber, and/or role
   * @throws NotFoundException if user not found
   * @throws ConflictException if email already taken by another user
   */
  async update(userId: string, mosqueId: string, dto: UpdateUserDto): Promise<User> {
    // Taking the admin role away from the last admin is refused (checked and saved in one go)
    if (dto.role && dto.role !== UserRole.ADMIN) {
      return this.userRepository.manager.transaction(async (manager) => {
        await this.assertNotLastAdmin(manager, userId, mosqueId);
        return this.applyUpdate(manager, userId, mosqueId, dto);
      });
    }
    return this.applyUpdate(this.userRepository.manager, userId, mosqueId, dto);
  }

  private async applyUpdate(manager: EntityManager, userId: string, mosqueId: string, dto: UpdateUserDto): Promise<User> {
    const user = await this.findInMosqueOrFail(userId, mosqueId, manager);

    // Check email uniqueness if updating email
    const email = dto.email ? normalizeEmail(dto.email) : undefined;
    if (email && email !== user.email) {
      if (await this.emailTaken(manager, email, userId)) {
        throw new ConflictException("Email already in use");
      }
      user.email = email;
    }

    // Update other fields if provided
    if (dto.fullName) user.fullName = dto.fullName;
    if (dto.phoneNumber) user.phoneNumber = dto.phoneNumber;
    if (dto.role) user.role = dto.role;

    return manager.save(user).catch((err: unknown) => {
      throw isUniqueViolation(err, "user", "email") ? new ConflictException("Email already in use") : err;
    });
  }

  /**
   * Delete user (Admin only)
   * @throws NotFoundException if user not found
   */
  async delete(userId: string, mosqueId: string): Promise<void> {
    await this.userRepository.manager.transaction(async (manager) => {
      await this.assertNotLastAdmin(manager, userId, mosqueId);
      // Read after the lock: an account another admin removed meanwhile answers 404
      const user = await this.findInMosqueOrFail(userId, mosqueId, manager);
      await manager.remove(user);
    });
  }

  /**
   * Refuses to take away a mosque's last admin (by a role change or a delete),
   * so a mosque always has someone to run it. The mosque's admin rows are
   * locked first, so two admins removing each other at once can't both pass.
   */
  private async assertNotLastAdmin(manager: EntityManager, userId: string, mosqueId: string): Promise<void> {
    const admins = await manager
      .getRepository(User)
      .createQueryBuilder("user")
      .select("user.id", "id")
      .where("user.mosqueId = :mosqueId AND user.role = :role", { mosqueId, role: UserRole.ADMIN })
      // Every caller locks the rows in the same order, so two at once wait instead of deadlocking
      .orderBy("user.id")
      .setLock("pessimistic_write")
      .getRawMany<{ id: string }>();
    const isAdmin = admins.some((admin) => admin.id === userId);
    if (isAdmin && admins.length === 1) throw new BadRequestException("A mosque needs at least one admin");
  }
}

