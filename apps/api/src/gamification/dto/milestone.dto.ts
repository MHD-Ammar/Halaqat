import { LEVEL_GIFT_MESSAGES, MILESTONE_FORM_MESSAGES, REWARD_FIELD_LIMITS as LIMITS } from "@halaqat/types";
import { Transform } from "class-transformer";
import { IsDefined, IsIn, IsInt, IsString, Max, Min, MinLength, ValidateIf } from "class-validator";


import { IsTextWhenGiven, TextUpTo } from "../../common/utils/dto-checks";
import { numberAsText, trimmedText } from "../../common/utils/dto-transforms";
import { RewardType } from "../entities/milestone-reward.entity";

// (each message has its Arabic line in error-messages.ts)
const level = { message: MILESTONE_FORM_MESSAGES.level };
const title = { message: MILESTONE_FORM_MESSAGES.title };
const value = { message: MILESTONE_FORM_MESSAGES.value };
const valueMissing = { message: MILESTONE_FORM_MESSAGES.valueMissing };
const kind = { message: LEVEL_GIFT_MESSAGES.type };

/** A level gift a mosque admin adds: its level, name, kind and what it gives */
export class CreateMilestoneDto {
  @IsInt(level)
  @Min(1, level)
  @Max(LIMITS.giftLevel, level)
  targetLevel!: number;

  @Transform(trimmedText)
  @IsString(title)
  @MinLength(1, title)
  @TextUpTo(LIMITS.text, title)
  title!: string;

  /** Extra XP when left out (the column's default) */
  @ValidateIf((_, value) => value !== undefined)
  @IsIn(Object.values(RewardType), kind)
  rewardType?: RewardType;

  @Transform(numberAsText)
  @IsDefined(valueMissing)
  @IsTextWhenGiven(value)
  @TextUpTo(LIMITS.text, value)
  rewardValue!: string;
}

/**
 * A change to one of the mosque's own gifts: any of the same fields, each
 * left out or given (null is no value for any of them)
 */
export class UpdateMilestoneDto {
  @ValidateIf((_, value) => value !== undefined)
  @IsInt(level)
  @Min(1, level)
  @Max(LIMITS.giftLevel, level)
  targetLevel?: number;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(trimmedText)
  @IsString(title)
  @MinLength(1, title)
  @TextUpTo(LIMITS.text, title)
  title?: string;

  @ValidateIf((_, value) => value !== undefined)
  @IsIn(Object.values(RewardType), kind)
  rewardType?: RewardType;

  @ValidateIf((_, value) => value !== undefined)
  @Transform(numberAsText)
  @IsDefined(valueMissing)
  @IsTextWhenGiven(value)
  @TextUpTo(LIMITS.text, value)
  rewardValue?: string;
}
