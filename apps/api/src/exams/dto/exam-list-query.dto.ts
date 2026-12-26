/**
 * Exam List Query DTO
 *
 * Optional filters for the exam list.
 */

import { ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsInt, IsOptional, IsUUID, Max, Min } from "class-validator";

export class ExamListQueryDto {
  @ApiPropertyOptional({ description: "Only this student's exams" })
  @IsUUID()
  @IsOptional()
  studentId?: string;

  @ApiPropertyOptional({ description: "Only exams of this juz (1-30)", example: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  @IsOptional()
  @Type(() => Number)
  juzNumber?: number;
}
