import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsOptional, IsString, Matches, MaxLength } from "class-validator";

import { trimmedText } from "../../common/utils/dto-transforms";

/** A parent opening the report: the code from the card, or the key their device kept */
export class OpenReportDto {
  @ApiProperty({ description: "The secret from the link" })
  @IsString()
  @MaxLength(64)
  token!: string;

  @ApiPropertyOptional({ example: "123456" })
  @IsOptional()
  @IsString()
  @Matches(/^\d{6}$/, { message: "The code is 6 digits" })
  code?: string;

  @ApiPropertyOptional({ description: "The key this device was given after a right code" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  remember?: string;
}

/** The teacher's note for the parents */
export class TeacherNoteDto {
  @ApiProperty({ maxLength: 500, nullable: true })
  @Transform(trimmedText)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}
