/**
 * Close Session DTO
 *
 * Closing a register saves the rows the teacher's screen showed, as they stand.
 */

import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsUUID } from "class-validator";

export class CloseSessionDto {
  @ApiProperty({
    description: "Students whose rows the teacher's screen showed, saved as they stand (required, may be empty); a row not listed stays unsaved",
    type: [String],
  })
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID(undefined, { each: true })
  confirmed!: string[];
}
