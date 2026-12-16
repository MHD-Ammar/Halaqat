/**
 * Submit Student Quest DTO
 *
 * Payload for submitting daily quests with form data
 */
import { IsNotEmpty, IsObject, IsOptional, IsString, Matches } from "class-validator";

export class SubmitStudentQuestDto {
  /**
   * The submission form data (varies by campaign)
   * e.g., { prayers: { fajr: 'mosque' }, quran: 5, tasks: true }
   */
  @IsObject()
  @IsNotEmpty()
  submissionData!: Record<string, unknown>;

  /**
   * Campaign UUID - links DailySubmission to the correct campaign.
   * If not provided, uses the currently active campaign.
   */
  @IsString()
  @IsOptional()
  campaignId?: string;

  /**
   * Optional date (YYYY-MM-DD). The day is always the mosque's today (its
   * time zone); any other date is refused, so clients can leave it out.
   */
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "localDate must be a date like 2026-03-10" })
  @IsOptional()
  localDate?: string;
}
