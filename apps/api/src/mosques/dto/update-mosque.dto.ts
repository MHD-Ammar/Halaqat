/**
 * Update Mosque DTO
 *
 * Data transfer object for updating mosque information.
 */

import { RECALL_AIM } from "@halaqat/types";
import { ApiProperty } from "@nestjs/swagger";
import { IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from "class-validator";

import { RECALL_AIM_MESSAGE } from "../../common/errors";

export class UpdateMosqueDto {
  @ApiProperty({
    description: "Name of the mosque",
    example: "مسجد النور",
  })
  @IsString()
  @IsNotEmpty({ message: "Mosque name is required" })
  @IsNotEmpty({ message: "Mosque name is required" })
  name!: string;

  @ApiProperty({
    description: "Weekly limit for manual points per teacher",
    example: 20,
    required: false,
  })
  @IsInt()
  @Min(0)
  @IsOptional()
  manualPointLimit?: number;

  @ApiProperty({
    description: "How sure, in percent, the mosque wants to be that a page is held before it is due for review",
    example: RECALL_AIM.default,
    required: false,
  })
  @IsInt({ message: RECALL_AIM_MESSAGE })
  @Min(RECALL_AIM.min, { message: RECALL_AIM_MESSAGE })
  @Max(RECALL_AIM.max, { message: RECALL_AIM_MESSAGE })
  @IsOptional()
  recallAim?: number;
}
