import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  Max,
  Min,
} from "class-validator";

import { PlanDirection } from "../entities/memorization-plan.entity";
import { NEW_PAGE_STEPS } from "../plan-schedule";

/** A student's memorization plan, as the teacher sets it */
export class SavePlanDto {
  @ApiProperty({ enum: PlanDirection, example: PlanDirection.BACKWARD })
  @IsEnum(PlanDirection)
  direction!: PlanDirection;

  @ApiProperty({ minimum: 1, maximum: 604, example: 604 })
  @IsInt()
  @Min(1)
  @Max(604)
  startPage!: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 604, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(604)
  targetPage?: number | null;

  @ApiProperty({ enum: NEW_PAGE_STEPS, example: 1, description: "New pages a study day: half a page or whole pages" })
  @IsIn(NEW_PAGE_STEPS)
  newPages!: number;

  @ApiProperty({ minimum: 0, maximum: 40, example: 2 })
  @IsInt()
  @Min(0)
  @Max(40)
  reviewPages!: number;

  @ApiProperty({ type: [Number], example: [6, 0, 1, 2, 3, 4], description: "0 = Sunday to 6 = Saturday" })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(7)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(6, { each: true })
  studyDays!: number[];
}
