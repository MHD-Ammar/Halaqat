import { SELLABLE_STORE_ITEM_TYPES, StoreItemType } from '@halaqat/types';
import { IsString, IsOptional, IsIn, IsNumber, IsBoolean, Min } from 'class-validator';

export class CreateStoreItemDto {
  @IsString()
  name!: string;

  @IsString()
  nameAr!: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  descriptionAr?: string;

  @IsIn(SELLABLE_STORE_ITEM_TYPES)
  type!: StoreItemType;

  @IsNumber()
  @Min(0)
  xpCost!: number;

  @IsString()
  rewardValue!: string;

  @IsString()
  @IsOptional()
  icon?: string;

  @IsNumber()
  @IsOptional()
  maxPerStudent?: number | null;

  @IsNumber()
  @IsOptional()
  stock?: number | null;

  @IsNumber()
  @IsOptional()
  @Min(1)
  minLevel?: number;

  /** The admin form sends this on create too; a new item is active by default */
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}

export class UpdateStoreItemDto extends CreateStoreItemDto {}
