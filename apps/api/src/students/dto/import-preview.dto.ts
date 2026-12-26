import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

/** A class list file (Excel .xlsx or CSV), sent as base64 */
export class ImportPreviewDto {
  @ApiProperty({ example: "students.xlsx" })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  fileName!: string;

  @ApiProperty({ description: "The file's bytes in base64 (up to about 70 KB of file)" })
  @IsString()
  @MinLength(1)
  @MaxLength(95_600, { message: "The file is too large" })
  contentBase64!: string;
}
