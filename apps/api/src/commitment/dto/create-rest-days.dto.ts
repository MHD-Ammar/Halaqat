import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsOptional, IsString, Matches, MaxLength } from "class-validator";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Rest days for a circle: one day, or a run of days */
export class CreateRestDaysDto {
  @ApiProperty({ example: "2027-01-09", description: "The first rest day" })
  @Matches(DAY, { message: "startDate must be a date like 2027-01-09" })
  startDate!: string;

  @ApiProperty({ example: "2027-01-12", description: "The last rest day, the same as the first for one day" })
  @Matches(DAY, { message: "endDate must be a date like 2027-01-09" })
  endDate!: string;

  @ApiPropertyOptional({ example: "Exams", maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  reason?: string;
}
