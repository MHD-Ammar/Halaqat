import { INT_COLUMN_MAX, SELLABLE_STORE_ITEM_TYPES, STORE_FORM_MESSAGES, StoreItemType, REWARD_FIELD_LIMITS as LIMITS } from '@halaqat/types';
import { Transform } from 'class-transformer';
import { IsString, IsOptional, IsIn, IsInt, IsBoolean, Max, Min, ValidateIf } from 'class-validator';

import { TextAtLeast, TextUpTo } from '../../common/utils/dto-checks';
import { numberAsText, trimmedText } from '../../common/utils/dto-transforms';

const name = { message: STORE_FORM_MESSAGES.name };
const nameAr = { message: STORE_FORM_MESSAGES.nameAr };
const icon = { message: STORE_FORM_MESSAGES.icon };
const number = { message: STORE_FORM_MESSAGES.number };
const kind = { message: STORE_FORM_MESSAGES.kind };
const value = { message: STORE_FORM_MESSAGES.value };
const description = { message: STORE_FORM_MESSAGES.description };
const active = { message: STORE_FORM_MESSAGES.active };

/** Checked only when the field is given (an edit leaves out what it didn't change) */
const WhenGiven = () => ValidateIf((_, value) => value !== undefined);

export class CreateStoreItemDto {
  @Transform(trimmedText)
  @IsString(name)
  @TextAtLeast(LIMITS.itemNameMin, name)
  @TextUpTo(LIMITS.text, name)
  name!: string;

  @Transform(trimmedText)
  @IsString(nameAr)
  @TextAtLeast(LIMITS.itemNameMin, nameAr)
  @TextUpTo(LIMITS.text, nameAr)
  nameAr!: string;

  @IsString(description)
  @IsOptional()
  description?: string;

  @IsString(description)
  @IsOptional()
  descriptionAr?: string;

  @IsIn(SELLABLE_STORE_ITEM_TYPES, kind)
  type!: StoreItemType;

  @IsInt(number)
  @Min(0, number)
  @Max(INT_COLUMN_MAX, number)
  xpCost!: number;

  @Transform(numberAsText)
  @IsString(value)
  @TextAtLeast(1, value)
  @TextUpTo(LIMITS.text, value)
  rewardValue!: string;

  @WhenGiven()
  @Transform(trimmedText)
  @IsString(icon)
  @TextAtLeast(1, icon)
  @TextUpTo(LIMITS.icon, icon)
  icon?: string;

  @IsInt(number)
  @Min(0, number)
  @Max(INT_COLUMN_MAX, number)
  @IsOptional()
  maxPerStudent?: number | null;

  @IsInt(number)
  @Min(0, number)
  @Max(INT_COLUMN_MAX, number)
  @IsOptional()
  stock?: number | null;

  @WhenGiven()
  @IsInt(number)
  @Min(1, number)
  @Max(INT_COLUMN_MAX, number)
  minLevel?: number;

  /** The admin form sends this on create too; a new item is active by default */
  @WhenGiven()
  @IsBoolean(active)
  isActive?: boolean;
}

/**
 * A change to an item: any of the same fields, each left out or given, so an
 * edit sends only what the admin changed (a value always with its kind)
 */
export class UpdateStoreItemDto {
  /** The stock the admin's form last read: a new stock is saved only while the item still holds it */
  @IsInt(number)
  @Min(0, number)
  @Max(INT_COLUMN_MAX, number)
  @IsOptional()
  stockWas?: number | null;

  @WhenGiven()
  @Transform(trimmedText)
  @IsString(name)
  @TextAtLeast(LIMITS.itemNameMin, name)
  @TextUpTo(LIMITS.text, name)
  name?: string;

  @WhenGiven()
  @Transform(trimmedText)
  @IsString(nameAr)
  @TextAtLeast(LIMITS.itemNameMin, nameAr)
  @TextUpTo(LIMITS.text, nameAr)
  nameAr?: string;

  @IsString(description)
  @IsOptional()
  description?: string;

  @IsString(description)
  @IsOptional()
  descriptionAr?: string;

  @WhenGiven()
  @IsIn(SELLABLE_STORE_ITEM_TYPES, kind)
  type?: StoreItemType;

  @WhenGiven()
  @IsInt(number)
  @Min(0, number)
  @Max(INT_COLUMN_MAX, number)
  xpCost?: number;

  @WhenGiven()
  @Transform(numberAsText)
  @IsString(value)
  @TextAtLeast(1, value)
  @TextUpTo(LIMITS.text, value)
  rewardValue?: string;

  @WhenGiven()
  @Transform(trimmedText)
  @IsString(icon)
  @TextAtLeast(1, icon)
  @TextUpTo(LIMITS.icon, icon)
  icon?: string;

  @IsInt(number)
  @Min(0, number)
  @Max(INT_COLUMN_MAX, number)
  @IsOptional()
  maxPerStudent?: number | null;

  @IsInt(number)
  @Min(0, number)
  @Max(INT_COLUMN_MAX, number)
  @IsOptional()
  stock?: number | null;

  @WhenGiven()
  @IsInt(number)
  @Min(1, number)
  @Max(INT_COLUMN_MAX, number)
  minLevel?: number;

  @WhenGiven()
  @IsBoolean(active)
  isActive?: boolean;
}

/** Whether an item is on sale, as the admin's switch shows it */
export class StoreItemActiveDto {
  @IsBoolean(active)
  isActive!: boolean;
}
