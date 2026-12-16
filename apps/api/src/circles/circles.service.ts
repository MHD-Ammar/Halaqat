/**
 * Circles Service
 *
 * Business logic for managing study circles.
 */

import { UserRole } from "@halaqat/types";
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { CreateCircleDto } from "./dto/create-circle.dto";
import { UpdateCircleDto } from "./dto/update-circle.dto";
import { Circle } from "./entities/circle.entity";
import { assertInMosque, findInMosqueOrFail } from "../common/utils/tenant-scope";
import { writableFields } from "../common/utils/writable-fields";
import { Student } from "../students/entities/student.entity";
import { User } from "../users/entities/user.entity";

@Injectable()
export class CirclesService {
  constructor(
    @InjectRepository(Circle)
    private circlesRepository: Repository<Circle>,
    @InjectRepository(User)
    private usersRepository: Repository<User>,
    @InjectRepository(Student)
    private studentsRepository: Repository<Student>,
  ) {}

  /**
   * Create a new circle and assign it to a teacher
   */
  async create(createCircleDto: CreateCircleDto, mosqueId: string): Promise<Circle> {
    const { teacherId, ...circleData } = createCircleDto;

    // teacherId is required (controller sets it for teachers, admin must provide it)
    if (!teacherId) {
      throw new BadRequestException("Teacher ID is required");
    }

    // Verify teacher exists in this mosque and has TEACHER role
    const teacher = await this.usersRepository.findOne({
      where: { id: teacherId, mosqueId },
    });

    if (!teacher) {
      throw new NotFoundException(`Teacher with ID ${teacherId} not found`);
    }

    if (teacher.role !== UserRole.TEACHER) {
      throw new BadRequestException(
        `User with ID ${teacherId} is not a teacher`,
      );
    }

    const circle = new Circle();
    Object.assign(circle, circleData);
    circle.teacherId = teacherId;
    circle.mosqueId = mosqueId;

    return this.circlesRepository.save(circle);
  }

  /**
   * Get all circles with teacher information (tenancy-aware)
   */
  async findAll(mosqueId: string): Promise<Circle[]> {
    return this.circlesRepository
      .createQueryBuilder("circle")
      .leftJoinAndSelect("circle.teacher", "teacher")
      .loadRelationCountAndMap("circle.studentCount", "circle.students")
      .where("circle.mosqueId = :mosqueId", { mosqueId })
      .orderBy("circle.createdAt", "DESC")
      .getMany();
  }

  /**
   * Get a single circle by ID with teacher and students
   */
  async findOne(id: string, mosqueId: string): Promise<Circle> {
    return findInMosqueOrFail(this.circlesRepository, id, mosqueId, "Circle", {
      teacher: true,
      students: true,
    });
  }

  /**
   * Throws 404 unless the circle belongs to the given mosque. withDeleted
   * lets a removed circle through, for screens that only read its history.
   */
  async assertInMosque(id: string, mosqueId: string, options: { withDeleted?: boolean } = {}): Promise<void> {
    await assertInMosque(this.circlesRepository, id, mosqueId, "Circle", options);
  }

  /**
   * Get circles assigned to a specific teacher
   */
  async findMyCircles(teacherId: string): Promise<Circle[]> {
    return this.circlesRepository.find({
      where: { teacherId },
      relations: ["teacher"],
      order: { name: "ASC" },
    });
  }

  /**
   * Update a circle
   */
  async update(id: string, mosqueId: string, updateCircleDto: UpdateCircleDto): Promise<Circle> {
    const circle = await this.findOne(id, mosqueId);

    // If teacherId is being updated, verify the new teacher is in this mosque
    if (updateCircleDto.teacherId) {
      const teacher = await this.usersRepository.findOne({
        where: { id: updateCircleDto.teacherId, mosqueId },
      });

      if (!teacher) {
        throw new NotFoundException(
          `Teacher with ID ${updateCircleDto.teacherId} not found`,
        );
      }

      if (teacher.role !== UserRole.TEACHER) {
        throw new BadRequestException(
          `User with ID ${updateCircleDto.teacherId} is not a teacher`,
        );
      }
    }

    Object.assign(circle, writableFields(updateCircleDto));
    return this.circlesRepository.save(circle);
  }

  /**
   * Soft delete a circle
   * Prevents deletion if circle has dependent students
   */
  async remove(id: string, mosqueId: string): Promise<void> {
    // Check the mosque first, so nothing is touched for another mosque's circle.
    const circle = await findInMosqueOrFail(this.circlesRepository, id, mosqueId, "Circle");

    // Unassign all students belonging to this circle, then soft-remove it.
    await this.studentsRepository.update({ circleId: id, mosqueId }, { circleId: null });
    await this.circlesRepository.softRemove(circle);
  }

  /**
   * Validate that a circle belongs to a specific teacher
   * Useful for authorization checks
   */
  async validateCircleOwnership(
    circleId: string,
    teacherId: string,
  ): Promise<boolean> {
    const circle = await this.circlesRepository.findOne({
      where: { id: circleId, teacherId },
    });

    return !!circle;
  }
}
