/**
 * Users Service
 *
 * Handles user CRUD operations with secure password hashing.
 */

import { UserRole } from "@halaqat/types";
import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import * as bcrypt from "bcrypt";
import { EntityManager, Repository, Not } from "typeorm";

import { CreateUserDto } from "./dto/create-user.dto";
import { UpdateUserDto } from "./dto/update-user.dto";
import { User } from "./entities/user.entity";
import { normalizeEmail } from "../common/utils/email";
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
    page: number = 1,
    limit: number = 20,
    role?: string,
    mosqueId?: string,
  ): Promise<{ data: User[]; meta: { total: number; page: number; lastPage: number; limit: number } }> {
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

    if (mosqueId) {
      query.andWhere("user.mosqueId = :mosqueId", { mosqueId });
    }

    const [data, total] = await query.getManyAndCount();

    return {
      data,
      meta: {
        total,
        page,
        lastPage: Math.ceil(total / limit),
        limit,
      },
    };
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
  private async findInMosqueOrFail(userId: string, mosqueId: string): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id: userId, mosqueId } });
    if (!user) {
      throw new NotFoundException("User not found");
    }
    return user;
  }

  /**
   * Update user role (Admin only)
   * @param userId - User ID
   * @param role - New role
   * @returns Updated user
   */
  async updateRole(userId: string, mosqueId: string, role: UserRole): Promise<User> {
    const user = await this.findInMosqueOrFail(userId, mosqueId);

    user.role = role;
    return this.userRepository.save(user);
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
    const user = await this.findInMosqueOrFail(userId, mosqueId);

    // Check email uniqueness if updating email
    const email = dto.email ? normalizeEmail(dto.email) : undefined;
    if (email && email !== user.email) {
      if (await this.emailTaken(this.userRepository.manager, email, userId)) {
        throw new ConflictException("Email already in use");
      }
      user.email = email;
    }

    // Update other fields if provided
    if (dto.fullName) user.fullName = dto.fullName;
    if (dto.phoneNumber) user.phoneNumber = dto.phoneNumber;
    if (dto.role) user.role = dto.role;

    return this.userRepository.save(user).catch((err: unknown) => {
      throw isUniqueViolation(err, "user", "email") ? new ConflictException("Email already in use") : err;
    });
  }

  /**
   * Delete user (Admin only)
   * @throws NotFoundException if user not found
   */
  async delete(userId: string, mosqueId: string): Promise<void> {
    const user = await this.findInMosqueOrFail(userId, mosqueId);

    await this.userRepository.remove(user);
  }
}

