import { CircleChallengeMetric } from "@halaqat/types";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { IsEnum, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from "class-validator";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A goal for the whole circle */
export class CreateCircleChallengeDto {
  @ApiProperty({ enum: CircleChallengeMetric })
  @IsEnum(CircleChallengeMetric)
  metric!: CircleChallengeMetric;

  @ApiProperty({ example: 300, description: "How much the whole circle aims for" })
  @IsInt()
  @Min(1)
  @Max(100000)
  target!: number;

  @ApiProperty({ example: 12, description: "The most one student's work counts each week" })
  @IsInt()
  @Min(1)
  @Max(1000)
  weeklyCap!: number;

  @ApiProperty({ example: "2027-01-02" })
  @Matches(DAY, { message: "startDate must be a date like 2027-01-02" })
  startDate!: string;

  @ApiProperty({ example: "2027-01-29" })
  @Matches(DAY, { message: "endDate must be a date like 2027-01-02" })
  endDate!: string;

  @ApiPropertyOptional({ example: "A trip to the park together", maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  reward?: string;
}
