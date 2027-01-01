import { isReminderTime, REMINDER_MESSAGES } from "@halaqat/types";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Type } from "class-transformer";
import { IsIn, IsNotEmptyObject, IsOptional, IsString, MaxLength, ValidateNested, registerDecorator } from "class-validator";

import { isPushEndpoint } from "../reminder-rules";

/** Said when a push subscription isn't a known push service's */
export const PUSH_ENDPOINT_MESSAGE = "Notifications can't be turned on from this browser";

/** A reminder time: a quarter hour from 07:00 to 20:45, or null to turn it off */
function IsReminderTimeOrNull() {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: "isReminderTimeOrNull",
      target: object.constructor,
      propertyName,
      options: { message: REMINDER_MESSAGES.invalidTime },
      validator: { validate: (value: unknown) => value === null || isReminderTime(value) },
    });
}

/** The student's daily reminder */
export class SetReminderDto {
  @ApiProperty({ example: "16:30", nullable: true, description: "A quarter hour from 07:00 to 20:45, or null for no daily reminder" })
  @IsReminderTimeOrNull()
  time!: string | null;
}

/** An https address of a known push service (the server posts to it) */
function IsPushEndpoint() {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: "isPushEndpoint",
      target: object.constructor,
      propertyName,
      options: { message: PUSH_ENDPOINT_MESSAGE },
      validator: { validate: (value: unknown) => typeof value === "string" && isPushEndpoint(value) },
    });
}

/** A push key as the browser gives it: base64url of exactly this many bytes (a public key starts 0x04) */
function IsPushKey(bytes: number, firstByte?: number) {
  return (object: object, propertyName: string) =>
    registerDecorator({
      name: "isPushKey",
      target: object.constructor,
      propertyName,
      options: { message: PUSH_ENDPOINT_MESSAGE },
      validator: {
        validate: (value: unknown) =>
          typeof value === "string" &&
          /^[A-Za-z0-9_-]+={0,2}$/.test(value) &&
          Buffer.from(value, "base64url").length === bytes &&
          (firstByte === undefined || Buffer.from(value, "base64url")[0] === firstByte),
      },
    });
}

class PushKeysDto {
  @IsString()
  @IsPushKey(16)
  auth!: string;

  @IsString()
  @IsPushKey(65, 0x04)
  p256dh!: string;
}

/** A phone's push subscription, as the browser gives it */
export class PushSubscriptionDto {
  @ApiProperty({ description: "An https address of a browser's push service" })
  @IsString()
  @MaxLength(1000)
  @IsPushEndpoint()
  endpoint!: string;

  @ApiProperty({ type: PushKeysDto })
  @IsNotEmptyObject()
  @ValidateNested()
  @Type(() => PushKeysDto)
  keys!: PushKeysDto;

  @ApiPropertyOptional({ description: "The server's public key the browser subscribed with (needed when the server has keys)" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  serverKey?: string;

  @ApiPropertyOptional({ enum: ["ar", "en"], description: "The app's language, which the pushes come in" })
  @IsOptional()
  @IsIn(["ar", "en"])
  locale?: "ar" | "en";
}

/** The subscription a phone drops */
export class PushEndpointDto {
  @ApiProperty()
  @IsString()
  @MaxLength(1000)
  endpoint!: string;
}
