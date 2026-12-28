/**
 * A mosque's exam rules, as the admin sets them in settings.
 */

import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsBoolean, IsNumber, Max, Min, ValidateNested } from "class-validator";

export class ExamDeductionsDto {
  @ApiProperty({ example: 1, description: "Points off a part's 100 for each memorization mistake" })
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(20)
  MEMORIZATION!: number;

  @ApiProperty({ example: 1 })
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(20)
  TASHKEEL!: number;

  @ApiProperty({ example: 0.5 })
  @IsNumber({ maxDecimalPlaces: 1 })
  @Min(0)
  @Max(20)
  TAJWEED!: number;
}

export class ExamRulesDto {
  @ApiProperty({ type: ExamDeductionsDto })
  @ValidateNested()
  @Type(() => ExamDeductionsDto)
  deductions!: ExamDeductionsDto;

  @ApiProperty({ example: 75, description: "The current part needs at least this to pass" })
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(0)
  @Max(100)
  partPassScore!: number;

  @ApiProperty({ example: 70, description: "The final score needs at least this to pass" })
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(0)
  @Max(100)
  examPassScore!: number;

  @ApiProperty({ example: true, description: "Whether exams also test earlier parts" })
  @IsBoolean()
  cumulativeEnabled!: boolean;
}
