/**
 * Bulk Attendance DTO
 *
 * Data transfer object for updating multiple attendance records at once.
 */

import { ApiProperty } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsOptional, IsUUID, ValidateNested } from "class-validator";

import { UpdateAttendanceDto } from "./update-attendance.dto";

export class BulkAttendanceDto {
  @ApiProperty({
    description: "Attendance changes to apply (required, may be empty); each row listed counts as saved by the teacher, changed or not",
    type: [UpdateAttendanceDto],
  })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => UpdateAttendanceDto)
  updates!: UpdateAttendanceDto[];

  @ApiProperty({
    description: "Students whose rows the teacher confirms as they stand (everyone else came); with no updates either, nothing changes",
    required: false,
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID(undefined, { each: true })
  confirmed?: string[];
}
