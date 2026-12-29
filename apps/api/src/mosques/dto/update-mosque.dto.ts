/**
 * Update Mosque DTO
 *
 * Data transfer object for updating mosque information.
 */

import { RECALL_AIM } from "@halaqat/types";
import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Min } from "class-validator";

import { RECALL_AIM_MESSAGE } from "../../common/errors";

/** Every whole percent the recall aim may take */
const RECALL_AIMS = Array.from({ length: RECALL_AIM.max - RECALL_AIM.min + 1 }, (_, i) => RECALL_AIM.min + i);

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
    type: "integer",
    minimum: RECALL_AIM.min,
    maximum: RECALL_AIM.max,
    required: false,
  })
  // One check, so a wrong value gets the message once (and its Arabic line)
  @IsIn(RECALL_AIMS, { message: RECALL_AIM_MESSAGE })
  @IsOptional()
  recallAim?: number;
}
