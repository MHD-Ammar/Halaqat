import { BadRequestException, NotFoundException } from "@nestjs/common";
import { EntityManager, LessThan, Raw } from "typeorm";

import { Campaign } from "./entities/campaign.entity";
import { DailySubmission } from "./entities/daily-submission.entity";
import { STREAK_BONUS_PAUSED, streakBonusFor } from "../common/constants/streak-multiplier";
import { awardXp, AwardXpResult } from "../gamification/award-xp";
import { dayAfter, earnsShield, missedDaysBetween, nextStreak, NextStreakResult, shieldsInUse, usableShields } from "../gamification/streak-shields";
import { Mosque } from "../mosques/entities/mosque.entity";
import { Student } from "../students/entities/student.entity";

/**
 * The date (YYYY-MM-DD) it is now in a time zone. An unknown zone counts as
 * UTC, so a bad setting never stops the daily challenge.
 */
export function dayInTimeZone(timeZone: string | null | undefined, now: Date = new Date()): string {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timeZone || "UTC",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now);
  } catch {
    return now.toISOString().split("T")[0]!;
  }
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

/** The mosque's time zone, which decides where its days start and end. */
export async function mosqueTimeZone(manager: EntityManager, mosqueId: string): Promise<string | undefined> {
  const mosque = await manager.findOne(Mosque, { where: { id: mosqueId }, select: ["id", "timeZone"] });
  return mosque?.timeZone;
}

/** Today's date in the mosque's time zone: the day the daily challenge counts for. */
export async function mosqueToday(manager: EntityManager, mosqueId: string, now: Date = new Date()): Promise<string> {
  return dayInTimeZone(await mosqueTimeZone(manager, mosqueId), now);
}

/**
 * The daily challenge is recorded only for the mosque's today. A device that
 * sends another day (a wrong clock, or trying to fill in a missed day) is
 * refused rather than recorded on a day it didn't mean.
 */
export function checkChallengeDate(localDate: string | undefined, today: string): string {
  if (localDate === undefined || localDate === today) return today;
  const parsed = Date.parse(`${localDate}T00:00:00Z`);
  if (Number.isNaN(parsed) || new Date(parsed).toISOString().split("T")[0] !== localDate) {
    throw new BadRequestException("localDate must be a date like 2026-03-10");
  }
  throw new BadRequestException("The daily challenge can only be recorded for today");
}

/**
 * The student's latest submission in a campaign that still counts toward a
 * streak (made after the last admin reset), optionally only days before
 * `before`. The reset time is compared inside the database, next to the
 * submission times it was written alongside.
 */
export function lastCountedSubmission(
  manager: EntityManager,
  studentId: string,
  campaignId: string,
  before?: string,
): Promise<Pick<DailySubmission, "id" | "submissionDate" | "streak"> | null> {
  return manager.findOne(DailySubmission, {
    where: {
      studentId,
      campaignId,
      ...(before ? { submissionDate: LessThan(before) } : {}),
      createdAt: Raw(
        (col) => `${col} > coalesce((select s.streak_reset_at from student s where s.id = :resetStudentId), '-infinity')`,
        { resetStudentId: studentId },
      ),
    },
    order: { submissionDate: "DESC" },
    select: ["id", "submissionDate", "streak"],
  });
}

/**
 * Today's daily-challenge streak for a student in one campaign, counted from
 * their last submission before today. Missed days are covered one shield each;
 * the shields used are taken off the given student, which must be locked by
 * the caller's transaction and saved there. Submissions from before an admin
 * reset don't count, so after a reset the streak starts again at 1.
 */
export async function streakForToday(
  manager: EntityManager,
  student: Student,
  today: string,
  campaignId: string,
): Promise<NextStreakResult> {
  const last = await lastCountedSubmission(manager, student.id, campaignId, today);
  const result = nextStreak({
    last: last ? { date: last.submissionDate, streak: last.streak } : null,
    today,
    shields: usableShields(student.streakShields),
  });
  if (result.shieldsUsed > 0) {
    student.streakShields -= result.shieldsUsed;
    student.lastShieldUsedAt = new Date();
  }
  return result;
}

/**
 * The streak a student shows now for a campaign, from their last counted
 * submission: it stands for today, the next day, or missed days their shields
 * can cover, otherwise 0.
 */
export function standingStreak(
  shields: number,
  last: { submissionDate: string; streak: number } | null,
  today: string,
): number {
  if (!last) return 0;
  if (last.submissionDate >= today) return last.streak;
  return missedDaysBetween(last.submissionDate, today) <= shields ? last.streak : 0;
}

/**
 * The student's last counted submission up to today in their mosque's active
 * campaign, with the mosque's today (no campaign: no submission). A row dated
 * after today, saved by an older app, doesn't hold the streak up.
 */
async function lastInActiveCampaign(
  manager: EntityManager,
  student: Pick<Student, "id" | "mosqueId">,
  today?: string,
): Promise<{ last: { submissionDate: string; streak: number } | null; today: string }> {
  const day = today ?? (await mosqueToday(manager, student.mosqueId));
  const campaign = await manager.findOne(Campaign, {
    where: { mosqueId: student.mosqueId, isActive: true },
    select: ["id"],
  });
  return {
    last: campaign ? await lastCountedSubmission(manager, student.id, campaign.id, dayAfter(day)) : null,
    today: day,
  };
}

/**
 * The streak a student stands on right now in their mosque's active campaign:
 * the one the next submission builds on, counting missed days the shields
 * can still cover (0 with no active campaign). It is also the streak that
 * multiplies quest and login-bonus XP, so every multiplier follows one rule.
 */
export async function standingStreakNow(
  manager: EntityManager,
  student: Pick<Student, "id" | "mosqueId" | "streakShields">,
  today?: string,
): Promise<number> {
  const { last, today: day } = await lastInActiveCampaign(manager, student, today);
  return standingStreak(usableShields(student.streakShields), last, day);
}

/** The streak a student is shown: none while the streak is paused (ADR 0001). */
export async function streakShownToStudent(
  manager: EntityManager,
  student: Pick<Student, "id" | "mosqueId" | "streakShields">,
  today?: string,
): Promise<number> {
  return STREAK_BONUS_PAUSED ? 0 : standingStreakNow(manager, student, today);
}

export interface RecordDailySubmissionInput {
  studentId: string;
  campaignId: string;
  /** The day the device says it is; it must be the mosque's today */
  localDate?: string;
  submissionData: Record<string, unknown>;
  /** XP from the form, before the streak and event multipliers */
  baseXp: number;
  eventMultiplier: number;
  /** The 400 message when today is already recorded (worded for who submits) */
  alreadyRecordedMessage: string;
}

export interface RecordDailySubmissionResult {
  submission: DailySubmission;
  today: string;
  earnedXp: number;
  streak: number;
  maxStreak: number;
  shieldsUsed: number;
  shieldEarned: boolean;
  streakShields: number;
  xp: AwardXpResult;
}

/**
 * Records one day of the daily challenge, the same way whoever submits it (the
 * student or their teacher): locks the student, refuses a second submission
 * for the day, works out the streak with one shield per missed day, gives the
 * XP (form XP x streak multiplier x event multiplier) through awardXp and
 * saves the streak. The submission keeps the XP really given, so the campaign
 * leaderboard and later corrections match the student's total.
 *
 * Must run inside a transaction. The caller adds the weekly league XP after
 * the commit.
 */
export async function recordDailySubmission(
  manager: EntityManager,
  input: RecordDailySubmissionInput,
): Promise<RecordDailySubmissionResult> {
  const { studentId, campaignId } = input;
  const student = await manager.findOne(Student, {
    where: { id: studentId },
    lock: { mode: "pessimistic_write" },
  });
  if (!student) throw new NotFoundException("Student not found");

  const today = checkChallengeDate(input.localDate, await mosqueToday(manager, student.mosqueId));

  // Checked under the lock, so a second tap gets "already recorded"
  const sameDay = await manager.exists(DailySubmission, {
    where: { studentId, campaignId, submissionDate: today },
  });
  if (sameDay) {
    throw new BadRequestException(input.alreadyRecordedMessage);
  }

  // The multiplier comes from the streak the student brings into today
  // (none while the streak is paused, ADR 0001)
  const { streak, shieldsUsed } = await streakForToday(manager, student, today, campaignId);
  const { multiplier } = streakBonusFor(streak - 1);
  const earnedXp = Math.round(input.baseXp * multiplier * input.eventMultiplier);

  const shieldEarned = shieldsInUse() && earnsShield(streak, student.streakShields);
  if (shieldEarned) student.streakShields += 1;
  const maxStreak = Math.max(student.maxStreak, streak);

  const submission = await manager.save(
    manager.create(DailySubmission, {
      studentId,
      mosqueId: student.mosqueId,
      submissionDate: today,
      submissionData: input.submissionData,
      xpEarned: earnedXp,
      streak,
      campaignId,
    }),
  );

  // XP, level, title and milestones go through awardXp
  const xp = await awardXp(manager, studentId, earnedXp);

  // Streak fields only: a full save would put back the XP read above
  await manager.update(Student, studentId, {
    currentStreak: streak,
    maxStreak,
    streakShields: student.streakShields,
    lastShieldUsedAt: student.lastShieldUsedAt,
  });

  return { submission, today, earnedXp, streak, maxStreak, shieldsUsed, shieldEarned, streakShields: student.streakShields, xp };
}
