import {
  Injectable,
  ForbiddenException,
  BadRequestException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import * as bcrypt from "bcrypt";
import * as ExcelJS from "exceljs";
import { Repository, ILike } from "typeorm";

import { CreateStudentDto } from "./dto/create-student.dto";
import { StudentQueryDto } from "./dto/student-query.dto";
import { UpdateStudentDto } from "./dto/update-student.dto";
import { Student } from "./entities/student.entity";
import {
  csvToTable,
  decodeCsv,
  excelCellText,
  ImportPreview,
  ImportRow,
  MAX_IMPORT_ROWS,
  MAX_XLSX_UNPACKED_BYTES,
  parseStudentRows,
  zipUnpackedSize,
} from "./import-rows";
import { CirclesService } from "../circles/circles.service";
import { ATTENDED_SQL } from "../commitment/commitment-rules";
import { findInMosqueOrFail } from "../common/utils/tenant-scope";
import { writableFields } from "../common/utils/writable-fields";
import { ParentAccessService } from "../parent-access/parent-access.service";

const SALT_ROUNDS = 10;

export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    lastPage: number;
    limit: number;
  };
}

export interface GeneratedCredentials {
  username: string;
  password: string;
}

/**
 * Simple Arabic-to-English transliteration map for common first names.
 * Only used for username prefix generation — not a full transliteration.
 */
const ARABIC_TO_LATIN: Record<string, string> = {
  'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a',
  'ب': 'b', 'ت': 't', 'ث': 'th',
  'ج': 'j', 'ح': 'h', 'خ': 'kh',
  'د': 'd', 'ذ': 'th', 'ر': 'r', 'ز': 'z',
  'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd',
  'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh',
  'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l',
  'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'w',
  'ي': 'y', 'ى': 'a', 'ة': 'h', 'ء': 'a',
  'ئ': 'e', 'ؤ': 'o',
};

/** A recitation on a student's profile */
export interface ProfileRecitation {
  id: string;
  type: string;
  quality: string;
  pageNumber: number | null;
  surahName: string | null;
  surahNameArabic: string | null;
  createdAt: Date;
}

/** Points given or spent, on a student's profile */
export interface ProfilePoints {
  id: string;
  amount: number;
  reason: string | null;
  sourceType: string;
  createdAt: Date;
}

/** A day's attendance on a student's profile */
export interface ProfileAttendance {
  id: string;
  status: string;
  createdAt: Date;
  sessionDate: string;
}

/** A student as an answer sends it: the saved entity keeps its password hash in memory */
export type PublicStudent = Omit<Student, "passwordHash">;

/** The student without the password hash (a freshly saved entity still holds it) */
export function withoutPasswordHash(student: Student): PublicStudent {
  const { passwordHash: _hash, ...rest } = student;
  return rest;
}

@Injectable()
export class StudentsService {
  constructor(
    @InjectRepository(Student)
    private studentsRepository: Repository<Student>,
    private circlesService: CirclesService,
    private parentAccess: ParentAccessService,
  ) {}

  /**
   * Expose the repository for query builder access (e.g. auth service)
   */
  getRepository(): Repository<Student> {
    return this.studentsRepository;
  }

  // ── Credential Generation Helpers ──────────────────────────────

  /**
   * Transliterate an Arabic string to a simple Latin equivalent.
   * Non-Arabic characters pass through unchanged.
   */
  private transliterate(text: string): string {
    return text
      .split("")
      .map((char) => ARABIC_TO_LATIN[char] ?? char)
      .join("");
  }

  /**
   * Generate a username prefix from a student's name.
   * Takes the first word, transliterates if Arabic, lowercases, strips non-alphanumeric.
   * Falls back to "stu" if the result is empty.
   */
  private generateUsernamePrefix(name: string): string {
    const firstName = name.trim().split(/\s+/)[0] || "stu";
    const transliterated = this.transliterate(firstName).toLowerCase();
    const cleaned = transliterated.replace(/[^a-z0-9]/g, "");
    return cleaned || "stu";
  }

  /**
   * Generate a random 4-digit number string (0000–9999).
   */
  private randomDigits(length: number): string {
    let result = "";
    for (let i = 0; i < length; i++) {
      result += Math.floor(Math.random() * 10).toString();
    }
    return result;
  }

  /**
   * Generate a 6-character alphanumeric password (uppercase + digits).
   * Characters I, O, 0, 1 are excluded to avoid confusion for kids.
   */
  private generatePassword(): string {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let password = "";
    for (let i = 0; i < 6; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return password;
  }

  /**
   * Generate a unique username + raw password for a student.
   * Retries up to 10 times if the generated username already exists.
   */
  private async generateStudentCredentials(
    name: string,
    /** Usernames already given out in the same batch, not saved yet */
    takenInBatch: Set<string> = new Set(),
  ): Promise<{ username: string; rawPassword: string }> {
    const prefix = this.generateUsernamePrefix(name);
    const rawPassword = this.generatePassword();

    let attempts = 0;
    while (attempts < 10) {
      const username = `${prefix}${this.randomDigits(4)}`;
      const existing =
        takenInBatch.has(username) ||
        (await this.studentsRepository.exists({ where: { username }, withDeleted: true }));
      if (!existing) {
        takenInBatch.add(username);
        return { username, rawPassword };
      }
      attempts++;
    }

    // Extremely unlikely fallback: use prefix + 6 digits
    let fallbackUsername = `${prefix}${this.randomDigits(6)}`;
    while (takenInBatch.has(fallbackUsername)) fallbackUsername = `${prefix}${this.randomDigits(6)}`;
    takenInBatch.add(fallbackUsername);
    return { username: fallbackUsername, rawPassword };
  }

  // ── CRUD Operations ────────────────────────────────────────────

  /**
   * Create a new student with auto-generated credentials (Admin flow)
   */
  async create(
    createStudentDto: CreateStudentDto,
    mosqueId: string,
  ): Promise<PublicStudent & { rawPassword: string }> {
    // Verify the circle exists in this mosque
    await this.circlesService.assertInMosque(createStudentDto.circleId, mosqueId);

    // Generate credentials
    const { username, rawPassword } = await this.generateStudentCredentials(
      createStudentDto.name,
    );
    const passwordHash = await bcrypt.hash(rawPassword, SALT_ROUNDS);

    const student = new Student();
    Object.assign(student, createStudentDto);
    student.mosqueId = mosqueId;
    student.username = username;
    student.passwordHash = passwordHash;

    const saved = await this.studentsRepository.save(student);

    // Return raw password once (not persisted in plaintext); the hash never leaves
    return { ...withoutPasswordHash(saved), rawPassword };
  }

  /**
   * Create a student with teacher ownership validation
   */
  async createForTeacher(
    createStudentDto: CreateStudentDto,
    teacherId: string,
    mosqueId: string,
  ): Promise<PublicStudent & { rawPassword: string }> {
    // Verify teacher owns the circle
    const isOwner = await this.circlesService.validateCircleOwnership(
      createStudentDto.circleId,
      teacherId,
    );

    if (!isOwner) {
      throw new ForbiddenException(
        "You do not have permission to add students to this circle",
      );
    }

    return this.create(createStudentDto, mosqueId);
  }

  /**
   * Add many students to a circle in one go (a class list or a first-run list)
   * Returns each student with their one-time raw password.
   */
  async bulkCreate(
    circleId: string,
    rows: ImportRow[],
    mosqueId: string,
  ): Promise<{ created: (PublicStudent & { rawPassword: string; parentToken: string | null; parentCode: string | null })[]; count: number }> {
    // Verify the circle exists in this mosque
    await this.circlesService.assertInMosque(circleId, mosqueId);

    const studentsToSave: Student[] = [];
    const passwordsToReturn: string[] = [];
    // Two students with the same first name in one list must not get the same username
    const takenInBatch = new Set<string>();
    const named = rows.map((row) => ({ row, name: row.name.trim() })).filter((r) => r.name);
    const credentials: { username: string; rawPassword: string }[] = [];
    for (const { name } of named) credentials.push(await this.generateStudentCredentials(name, takenInBatch));
    // Hashing runs on several threads at once, so a list of 300 doesn't take minutes
    const hashes = await Promise.all(credentials.map((c) => bcrypt.hash(c.rawPassword, SALT_ROUNDS)));

    for (const [index, { row, name: trimmedName }] of named.entries()) {
      const { username, rawPassword } = credentials[index]!;
      const passwordHash = hashes[index]!;

      const student = new Student();
      student.name = trimmedName;
      student.guardianName = row.guardianName?.trim() || null;
      student.guardianPhone = row.guardianPhone?.trim() || null;
      student.circleId = circleId;
      student.mosqueId = mosqueId;
      student.username = username;
      student.passwordHash = passwordHash;

      studentsToSave.push(student);
      passwordsToReturn.push(rawPassword);
    }

    // The students and their parents' links and codes (for the login cards) are saved together
    const { savedStudents, parentLinks } = await this.studentsRepository.manager.transaction(async (manager) => {
      const saved = await manager.save(Student, studentsToSave);
      return { savedStudents: saved, parentLinks: await this.parentAccess.issueForNew(manager, saved) };
    });

    const results = savedStudents.map((saved, index) => ({
      ...withoutPasswordHash(saved),
      rawPassword: passwordsToReturn[index] as string,
      parentToken: parentLinks.get(saved.id)?.token ?? null,
      parentCode: parentLinks.get(saved.id)?.code ?? null,
    }));

    return {
      created: results,
      count: results.length,
    };
  }

  /**
   * Bulk create students with teacher ownership validation
   */
  async bulkCreateForTeacher(
    circleId: string,
    rows: ImportRow[],
    teacherId: string,
    mosqueId: string,
  ): Promise<{ created: (PublicStudent & { rawPassword: string; parentToken: string | null; parentCode: string | null })[]; count: number }> {
    // Verify teacher owns the circle
    const isOwner = await this.circlesService.validateCircleOwnership(
      circleId,
      teacherId,
    );

    if (!isOwner) {
      throw new ForbiddenException(
        "You do not have permission to add students to this circle",
      );
    }

    return this.bulkCreate(circleId, rows, mosqueId);
  }

  /**
   * Read a class list (Excel .xlsx or CSV, base64) into students to add,
   * without saving anything: the admin checks the list first.
   */
  async previewImport(fileName: string, contentBase64: string): Promise<ImportPreview> {
    const bytes = Buffer.from(contentBase64, "base64");
    if (/\.xlsx$/i.test(fileName)) {
      const unpacked = zipUnpackedSize(bytes, MAX_XLSX_UNPACKED_BYTES);
      if (unpacked === null) throw new BadRequestException("The file could not be read; save it as .xlsx or CSV");
      if (unpacked > MAX_XLSX_UNPACKED_BYTES) throw new BadRequestException("The file is too large");
      const workbook = new ExcelJS.Workbook();
      try {
        await workbook.xlsx.load(bytes as unknown as ExcelJS.Buffer);
      } catch {
        throw new BadRequestException("The file could not be read; save it as .xlsx or CSV");
      }
      const sheet = workbook.worksheets[0];
      const table: string[][] = [];
      // Enough rows for the most students, a header and some blank lines; the rest is ignored
      const lastRow = Math.min(sheet?.rowCount ?? 0, MAX_IMPORT_ROWS + 50);
      for (let r = 1; r <= lastRow; r++) {
        const cells: string[] = [];
        sheet!.getRow(r).eachCell({ includeEmpty: true }, (cell, col) => {
          cells[col - 1] = excelCellText(cell.value, cell.text ?? "");
        });
        table.push(Array.from(cells, (c) => c ?? ""));
      }
      const preview = parseStudentRows(table);
      // Rows with something in them past those read are too many for one import
      // anyway (rows that only carry formatting don't count)
      let more = false;
      sheet?.eachRow((row, rowNumber) => {
        if (rowNumber > lastRow && row.hasValues) more = true;
      });
      if (more) preview.skipped.push({ line: lastRow + 1, reason: "tooMany" });
      return preview;
    }
    if (/\.(csv|txt|tsv)$/i.test(fileName)) {
      return parseStudentRows(csvToTable(decodeCsv(bytes)));
    }
    throw new BadRequestException("The file could not be read; save it as .xlsx or CSV");
  }

  /**
   * Get all students with pagination and filtering (tenancy-aware)
   */
  async findAll(
    query: StudentQueryDto,
    mosqueId: string,
    teacherId?: string,
  ): Promise<PaginatedResult<Student>> {
    const { page = 1, limit = 20, search, circleId } = query;
    const skip = (page - 1) * limit;

    // Use QueryBuilder for flexibility with joins and filtering
    const qb = this.studentsRepository.createQueryBuilder("student")
      .leftJoinAndSelect("student.circle", "circle")
      .where("student.mosque_id = :mosqueId", { mosqueId });

    // Search filter
    if (search) {
      qb.andWhere("student.name ILIKE :search", { search: `%${search}%` });
    }

    // Circle filter
    if (circleId) {
      qb.andWhere("student.circle_id = :circleId", { circleId });
    }

    // Teacher filter (if provided)
    if (teacherId) {
      qb.andWhere("circle.teacherId = :teacherId", { teacherId });
    }

    // Ordering and Pagination
    qb.orderBy("student.name", "ASC")
      .skip(skip)
      .take(limit);

    const [data, total] = await qb.getManyAndCount();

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

  /**
   * Students of a circle for a staff request: another mosque's circle is a
   * 404, not an empty list.
   */
  async findByCircleInMosque(circleId: string, mosqueId: string): Promise<Student[]> {
    // A removed circle of this mosque still answers (an empty list, as before)
    await this.circlesService.assertInMosque(circleId, mosqueId, { withDeleted: true });
    return this.findByCircle(circleId, mosqueId);
  }

  /**
   * Get students by circle ID (sorted alphabetically). For callers that
   * have already checked access to the circle.
   */
  async findByCircle(circleId: string, mosqueId: string): Promise<Student[]> {
    return this.studentsRepository.find({
      where: { circleId, mosqueId },
      order: { name: "ASC" },
    });
  }

  /**
   * Get students without a circle assignment (unassigned)
   * Optionally filter by search term
   */
  async findUnassigned(mosqueId: string, search?: string): Promise<Student[]> {
    const queryBuilder = this.studentsRepository
      .createQueryBuilder("student")
      .where("student.circleId IS NULL")
      .andWhere("student.mosqueId = :mosqueId", { mosqueId })
      .orderBy("student.name", "ASC")
      .take(50);

    if (search && search.trim()) {
      queryBuilder.andWhere("student.name ILIKE :search", {
        search: `%${search.trim()}%`,
      });
    }

    return queryBuilder.getMany();
  }

  /**
   * Load a student by id with no mosque check. Only for resolving the
   * student behind a verified JWT; every request path uses findOne.
   */
  async findByIdForAuth(id: string): Promise<Student | null> {
    return this.studentsRepository.findOne({ where: { id } });
  }

  /**
   * Get a single student by ID within a mosque.
   * With teacherId, the student must also be in one of that teacher's circles.
   */
  async findOne(id: string, mosqueId: string, teacherId?: string): Promise<Student> {
    const student = await findInMosqueOrFail(
      this.studentsRepository,
      id,
      mosqueId,
      "Student",
      { circle: true },
    );

    // If teacherId provided, verify ownership
    if (teacherId && student.circle?.teacherId !== teacherId) {
      throw new ForbiddenException("You do not have permission to view this student");
    }

    return student;
  }

  /**
   * Search students by name (case-insensitive)
   */
  async searchByName(mosqueId: string, term: string): Promise<Student[]> {
    return this.studentsRepository.find({
      where: { name: ILike(`%${term}%`), mosqueId },
      relations: ["circle"],
      order: { name: "ASC" },
      take: 20,
    });
  }

  /**
   * Update a student
   */
  async update(
    id: string,
    mosqueId: string,
    updateStudentDto: UpdateStudentDto,
    teacherId?: string,
  ): Promise<Student> {
    const student = await this.findOne(id, mosqueId, teacherId);

    // If circleId is being updated, verify the new circle is in this mosque and belongs to the teacher
    if (updateStudentDto.circleId) {
      const circle = await this.circlesService.findOne(updateStudentDto.circleId, mosqueId);
      if (teacherId && circle.teacherId !== teacherId) {
        throw new ForbiddenException("Cannot move student to a circle you do not own");
      }
    }

    // Write only the profile fields sent. A full save of the row loaded above
    // could put back an old XP, points or streak that changed in the meantime.
    const changes = writableFields(updateStudentDto);
    if (Object.keys(changes).length > 0) {
      await this.studentsRepository.update({ id: student.id, mosqueId }, changes);
    }
    return this.findOne(student.id, mosqueId);
  }

  /**
   * Soft delete a student
   */
  async remove(id: string, mosqueId: string, teacherId?: string): Promise<void> {
    const student = await this.findOne(id, mosqueId, teacherId);
    await this.studentsRepository.softRemove(student);
  }

  /**
   * Get comprehensive student profile with aggregated stats
   */
  async getStudentProfile(id: string, mosqueId: string, teacherId?: string): Promise<{
    student: Student;
    stats: {
      attendanceRate: number;
      totalRecitations: number;
      totalPoints: number;
    };
    recentActivity: ProfileRecitation[];
    pointsHistory: ProfilePoints[];
    attendanceHistory: ProfileAttendance[];
  }> {
    const student = await this.findOne(id, mosqueId, teacherId);

    // Parallel queries for all aggregated data
    const [attendanceData, recitationCount, recitations, pointsHistory, attendanceHistory] = await Promise.all([
      // Attendance stats
      this.studentsRepository.manager
        .createQueryBuilder()
        .select("COUNT(*)", "total")
        // Late still came, as everywhere else
        .addSelect(`SUM(CASE WHEN a.status IN (${ATTENDED_SQL}) THEN 1 ELSE 0 END)`, "present")
        .from("attendance", "a")
        .innerJoin("session", "s", "s.id = a.session_id AND s.deleted_at IS NULL")
        .where("a.student_id = :studentId AND a.deleted_at IS NULL", { studentId: id })
        .getRawOne(),

      // Every recitation (the stat), and the last 10 with surah names
      this.studentsRepository.manager
        .createQueryBuilder()
        .from("recitation", "r")
        .where("r.student_id = :studentId AND r.deleted_at IS NULL", { studentId: id })
        .getCount(),

      // Recent recitations (last 10) with surah names
      this.studentsRepository.manager
        .createQueryBuilder()
        .select([
          'r.id as "id"',
          'r.type as "type"',
          'r.quality as "quality"',
          'r.page_number as "pageNumber"',
          's.name_english as "surahName"',
          's.name_arabic as "surahNameArabic"',
          'r.created_at as "createdAt"',
        ])
        .from("recitation", "r")
        .leftJoin("surah", "s", "s.id = r.surah_id")
        .where("r.student_id = :studentId AND r.deleted_at IS NULL", { studentId: id })
        .orderBy("r.created_at", "DESC")
        .limit(10)
        .getRawMany<ProfileRecitation>(),

      // Points history (last 10)
      this.studentsRepository.manager
        .createQueryBuilder()
        .select([
          'pt.id as "id"',
          'pt.amount as "amount"',
          'pt.reason as "reason"',
          'pt.source_type as "sourceType"',
          'pt.created_at as "createdAt"',
        ])
        .from("point_transaction", "pt")
        .where("pt.student_id = :studentId AND pt.deleted_at IS NULL", { studentId: id })
        .orderBy("pt.created_at", "DESC")
        .limit(10)
        .getRawMany<ProfilePoints>(),

      // Attendance history (last 20), from sessions that still stand, as the rate counts
      this.studentsRepository.manager
        .createQueryBuilder()
        .select([
          'a.id as "id"',
          'a.status as "status"',
          'a.created_at as "createdAt"',
          'sess.date as "sessionDate"',
        ])
        .from("attendance", "a")
        .innerJoin("session", "sess", "sess.id = a.session_id AND sess.deleted_at IS NULL")
        .where("a.student_id = :studentId AND a.deleted_at IS NULL", { studentId: id })
        .orderBy("sess.date", "DESC")
        .limit(20)
        .getRawMany<ProfileAttendance>(),
    ]);

    // Calculate stats
    const totalAttendances = parseInt(attendanceData?.total || "0", 10);
    const presentCount = parseInt(attendanceData?.present || "0", 10);
    const attendanceRate =
      totalAttendances > 0
        ? Math.round((presentCount / totalAttendances) * 100)
        : 0;

    return {
      student,
      stats: {
        attendanceRate,
        totalRecitations: recitationCount,
        totalPoints: student.totalPoints,
      },
      recentActivity: recitations,
      pointsHistory,
      attendanceHistory,
    };
  }

  /**
   * Generate/reset login credentials for a student.
   * Hashes password directly on the Student entity.
   * Returns the raw credentials to the teacher (one-time visibility).
   */
  async generateCredentials(
    studentId: string,
    mosqueId: string,
    teacherId?: string,
  ): Promise<GeneratedCredentials> {
    const student = await this.findOne(studentId, mosqueId, teacherId);

    // Generate new credentials
    const { username, rawPassword } =
      await this.generateStudentCredentials(student.name);
    const passwordHash = await bcrypt.hash(rawPassword, SALT_ROUNDS);

    // Only the login fields change, so XP or points earned meanwhile are kept
    await this.studentsRepository.update({ id: student.id, mosqueId }, { username, passwordHash });

    return {
      username,
      password: rawPassword,
    };
  }
}

