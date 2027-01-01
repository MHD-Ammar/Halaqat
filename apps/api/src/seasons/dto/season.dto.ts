import { SEASON } from "@halaqat/types";
import { ApiProperty, ApiPropertyOptional, PartialType } from "@nestjs/swagger";
import { IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** A new season: its name, its story and the Saturday it starts */
export class CreateSeasonDto {
  @ApiProperty({ example: "Ramadan season", maxLength: SEASON.nameMax })
  @IsString()
  @MinLength(1)
  @MaxLength(SEASON.nameMax)
  name!: string;

  @ApiPropertyOptional({ example: "Eight weeks to finish a juz together", maxLength: SEASON.storyMax })
  @IsOptional()
  @IsString()
  @MaxLength(SEASON.storyMax)
  story?: string;

  @ApiProperty({ example: "2027-02-06", description: "A Saturday after today" })
  @Matches(DAY, { message: "startsOn must be a date like 2027-02-06" })
  startsOn!: string;
}

/** A change to a season: any of its fields (the start only before it starts; a null story clears it) */
export class UpdateSeasonDto extends PartialType(CreateSeasonDto) {}
