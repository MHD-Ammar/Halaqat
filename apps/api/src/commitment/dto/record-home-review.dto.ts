import { HOME_REVIEW } from "@halaqat/types";
import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt } from "class-validator";


export class RecordHomeReviewDto {
  @ApiProperty({
    description: "The pages reviewed at home today",
    example: [585, 588],
  })
  @IsArray({ message: "Pick at least one page you reviewed" })
  @ArrayMinSize(1, { message: "Pick at least one page you reviewed" })
  @ArrayMaxSize(HOME_REVIEW.maxPages, {
    message: "That's too many pages for one day's review",
  })
  @IsInt({ each: true, message: "A page is a number from 1 to 604" })
  pages!: number[];
}
