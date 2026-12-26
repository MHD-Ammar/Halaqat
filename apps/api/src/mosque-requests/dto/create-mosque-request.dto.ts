import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import { IsEmail, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";

/** Spaces around a value don't count toward its length */
const trim = Transform(({ value }) => (typeof value === "string" ? value.trim() : value));

/** A mosque asking to join, with its first admin */
export class CreateMosqueRequestDto {
  @ApiProperty({ example: "مسجد النور" })
  @trim
  @IsString()
  @MinLength(2, { message: "Mosque name must be at least 2 characters" })
  @MaxLength(100)
  mosqueName!: string;

  @ApiPropertyOptional({ example: "دمشق" })
  @trim
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiProperty({ example: "أبو محمد" })
  @trim
  @IsString()
  @MinLength(2, { message: "Full name must be at least 2 characters" })
  @MaxLength(100)
  adminName!: string;

  @ApiProperty({ example: "admin@example.com" })
  @IsEmail({}, { message: "Please provide a valid email address" })
  @MaxLength(255)
  email!: string;

  @ApiProperty({ example: "0999999999" })
  @trim
  @IsString()
  @Matches(/^(?=(?:\D*\d){6})[0-9+\-\s()]+$/, { message: "Please enter a valid phone number" })
  @MaxLength(20, { message: "Phone number must be at most 20 characters" })
  phoneNumber!: string;

  @ApiProperty({ minLength: 8 })
  @IsString()
  @MinLength(8, { message: "Password must be at least 8 characters" })
  @MaxLength(100)
  password!: string;

  @ApiPropertyOptional({ example: "3 حلقات، 40 طالب" })
  @trim
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
