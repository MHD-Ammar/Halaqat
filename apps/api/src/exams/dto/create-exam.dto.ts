/**
 * Create Exam DTO
 *
 * Data transfer object for starting a new exam session.
 */

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  IsUUID,
  IsDateString,
  IsOptional,
  IsString,
  IsArray,
  IsInt,
  Min,
  Max,
} from "class-validator";

export class CreateExamDto {
  /**
   * ID of the student being tested
   */
  @ApiProperty({
    description: "UUID of the student being tested",
    example: "123e4567-e89b-12d3-a456-426614174000",
  })
  @IsUUID()
  studentId!: string;

  /**
   * Date of the exam (defaults to current date if not provided)
   */
  @ApiPropertyOptional({
    description: "Date of the exam (ISO format)",
    example: "2026-01-23",
  })
  @IsOptional()
  @IsDateString()
  date?: string;

  /**
   * Optional notes about the exam
   */
  @ApiPropertyOptional({
    description: "Optional notes about the exam",
    example: "Testing Juz 30",
  })
  @IsOptional()
  @IsString()
  notes?: string;

  /**
   * The main Juz/Part being tested (1-30)
   */
  @ApiProperty({
    description: "The main Juz/Part number being tested (1-30)",
    example: 1,
  })
  @IsInt()
  @Min(1)
  @Max(30)
  juzNumber!: number;

  /**
   * Array of Juz/Part numbers tested in this exam (1-30)
   */
  @ApiPropertyOptional({
    description: "Array of Juz/Part numbers tested (1-30)",
    example: [1, 2],
  })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(30, { each: true })
  testedParts?: number[];

  /**
   * An exam this examiner started for the student and never scored (the marks
   * were refused, then the part changed): it is used again, so no unscored
   * exam is left behind
   */
  @ApiPropertyOptional({ description: "An unscored exam of this examiner to use again" })
  @IsOptional()
  @IsUUID()
  reuseExamId?: string;
}
