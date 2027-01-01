/**
 * Bulk Create Students DTO
 *
 * Data transfer object for bulk importing students.
 * A circle and the students to add to it, each with their guardian's details when known.
 */

import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import {
  IsString,
  IsNotEmpty,
  IsUUID,
  IsArray,
  ArrayMinSize,
  ArrayMaxSize,
  IsOptional,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from "class-validator";

export class BulkCreateStudentsDto {
  @ApiProperty({
    description: "UUID of the circle to assign students to",
    example: "123e4567-e89b-12d3-a456-426614174000",
  })
  @IsUUID()
  @IsNotEmpty()
  circleId!: string;

  @ApiProperty({
    description: "The students to add, each with their guardian's details when known",
    type: () => [BulkStudentRowDto],
  })
  @IsArray()
  @ArrayMinSize(1, { message: "At least one student name is required" })
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => BulkStudentRowDto)
  students!: BulkStudentRowDto[];
}

/** One student of an import */
export class BulkStudentRowDto {
  @ApiProperty({ example: "أحمد محمد" })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @ApiPropertyOptional({ example: "محمد أحمد" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  guardianName?: string;

  @ApiPropertyOptional({ example: "0999999999" })
  @IsOptional()
  @IsString()
  @Matches(/^[0-9+\-\s()]+$/, { message: "Please enter a valid phone number" })
  @MaxLength(20, { message: "Phone number must be at most 20 characters" })
  guardianPhone?: string;
}
