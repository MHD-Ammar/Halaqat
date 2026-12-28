/**
 * Submit Exam DTO
 *
 * What the examiner marked: each question, the pages it covered on the mushaf
 * and the mistakes on its words (or, for a question not asked on the mushaf,
 * the mistakes counted by type). The server works out every score from the
 * mosque's exam rules; no score is sent.
 */

import { ExamQuestionType } from "@halaqat/types";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from "class-validator";

import { MistakeItemDto } from "../../mushaf/dto/bulk-create-mistakes.dto";

export class MistakeCountsDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  MEMORIZATION?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  TASHKEEL?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(200)
  TAJWEED?: number;
}

export class ExamQuestionDto {
  @ApiProperty({ enum: ExamQuestionType, example: ExamQuestionType.CURRENT_PART })
  @IsEnum(ExamQuestionType)
  type!: ExamQuestionType;

  @ApiProperty({ description: "The juz the question is from (1-30)", example: 30 })
  @IsInt()
  @Min(1)
  @Max(30)
  juzNumber!: number;

  @ApiPropertyOptional({ description: "First page of the question on the mushaf", example: 582 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(604)
  fromPage?: number;

  @ApiPropertyOptional({ description: "Last page of the question on the mushaf", example: 583 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(604)
  toPage?: number;

  @ApiPropertyOptional({ description: "Where the question starts, in the examiner's words" })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  questionText?: string;

  @ApiPropertyOptional({ description: "Mistakes on the question's words (needs its pages)", type: [MistakeItemDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => MistakeItemDto)
  words?: MistakeItemDto[];

  @ApiPropertyOptional({ description: "Mistakes by type, for a question not asked on the mushaf" })
  @IsOptional()
  @ValidateNested()
  @Type(() => MistakeCountsDto)
  mistakes?: MistakeCountsDto;
}

export class SubmitExamDto {
  @ApiProperty({ type: [ExamQuestionDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ExamQuestionDto)
  questions!: ExamQuestionDto[];

  @ApiPropertyOptional({ description: "Notes about the exam" })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
