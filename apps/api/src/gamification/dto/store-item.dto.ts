import { StoreItemType } from '@halaqat/types';
import { IsString, IsOptional, IsEnum, IsNumber, IsBoolean, Min } from 'class-validator';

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

  @IsEnum(StoreItemType)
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
