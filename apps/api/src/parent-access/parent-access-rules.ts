/**
 * The rules behind a parent's link to their child's weekly report: secret
 * links, 6-digit codes, a lock after wrong codes, and a "remember this
 * device" key. Pure functions, unit-tested.
 */

import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

import type { WeekCommitment } from "../commitment/commitment-rules";
import { SOON_FROM, STABLE_FROM } from "../memory/page-memory-rules";

/** Wrong codes in a row before the link locks for a while */
export const MAX_WRONG_CODES = 5;
/** How long a link stays locked after too many wrong codes */
export const LOCK_MINUTES = 15;
/** How long a device that entered the code is remembered */
export const REMEMBER_DAYS = 180;

/** A link token nobody can guess: 32 random bytes, URL-safe */
export function newLinkToken(): string {
  return randomBytes(32).toString("base64url");
}

/** A 6-digit code, printed on the student's card */
export function newParentCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** Whether a string looks like a link token, before any database lookup */
export function isLinkToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
}

/**
 * After a code try: how many tries in a row now, and until when the link is
 * locked (if it is). The count starts over at each lock, so it stays small.
 */
export function afterWrongCode(wrongSoFar: number, now: Date): { wrongCodes: number; lockedUntil: Date | null } {
  const wrongCodes = wrongSoFar + 1;
  if (wrongCodes < MAX_WRONG_CODES) return { wrongCodes, lockedUntil: null };
  return { wrongCodes: 0, lockedUntil: new Date(now.getTime() + LOCK_MINUTES * 60_000) };
}

/** Whether the link is locked now */
export function isLocked(lockedUntil: Date | null, now: Date): boolean {
  return !!lockedUntil && lockedUntil.getTime() > now.getTime();
}

function sign(secret: string, accessId: string, issued: number): string {
  return createHmac("sha256", `${secret}:parent-device`).update(`${accessId}.${issued}`).digest("base64url");
}

/**
 * A key the parent's browser keeps after a right code, so it isn't asked
 * again. Tied to this link: a new link (or a removed one) makes it worthless.
 */
export function rememberKey(secret: string, accessId: string, now: Date): string {
  const issued = Math.floor(now.getTime() / 86_400_000);
  return `${issued}.${sign(secret, accessId, issued)}`;
}

/** Whether a remembered-device key is good for this link and not too old */
export function isRememberKeyValid(secret: string, accessId: string, key: unknown, now: Date): boolean {
  if (typeof key !== "string") return false;
  const [issuedText, mac] = key.split(".");
  const issued = Number(issuedText);
  if (!Number.isInteger(issued) || !mac) return false;
  const today = Math.floor(now.getTime() / 86_400_000);
  if (issued > today || today - issued > REMEMBER_DAYS) return false;
  const expected = Buffer.from(sign(secret, accessId, issued));
  const given = Buffer.from(mac);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * A guardian's phone as wa.me wants it: digits only, with the country code.
 * A local Syrian number (09…) gets 963 in place of its leading 0; a number
 * already starting with + or 00 keeps its own code. Null when it can't be one.
 */
export function whatsappNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  let digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) {
    // already international
  } else if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    digits = `963${digits.slice(1)}`;
  }
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
}

/** The rate-limit key for opening a report: the link it opens */
export function parentTracker(body: unknown): string {
  const token = (body as { token?: unknown } | undefined)?.token;
  return `parent|${typeof token === "string" ? token.slice(0, 64) : ""}`;
}

/** One juz as the parents' summary needs it */
export interface JuzHeld {
  juz: number;
  /** 0 to 100, null when nothing in it is memorized yet */
  score: number | null;
  learnedPages: number;
  totalPages: number;
}

/** One good thing to tell the parents this week */
export type ParentStrength = { kind: "HELD_JUZ"; juz: number } | { kind: "NEW_PAGES"; pages: number };

/** One step the family can take next week */
export type ParentStep = { kind: "REVIEW_JUZ"; juz: number } | { kind: "COME_MORE" } | { kind: "KEEP_GOING" };

export interface ParentWeekWord {
  /** Days of the week's goal kept, and the goal (0 when nothing is planned) */
  kept: number;
  goal: number;
  /** The goal is empty because the teacher declared rest days, not because nothing is planned */
  rest: boolean;
  strength: ParentStrength | null;
  step: ParentStep;
}

/**
 * The reference study's weekly summary for parents: the days kept, one
 * strength and one step, in plain words and no scores. It uses the stability
 * map's thresholds (a juz "stable" is held well, one "calling" needs review).
 *
 * The strength is a juz held firmly with at least half of it memorized, else
 * the new pages of the week. The step is the weakest juz that calls for
 * review, else coming more often once a planned day has passed unkept, else
 * keeping on.
 */
export function parentWeekWord(input: {
  juz: readonly JuzHeld[];
  newPagesThisWeek: number;
  /** The student's weekly commitment, the same one the student sees */
  week: Pick<WeekCommitment, "goal" | "done" | "days">;
  /** The mosque's today */
  today: string;
}): ParentWeekWord {
  const { goal, done: kept, days } = input.week;
  const memorized = input.juz.filter((j): j is JuzHeld & { score: number } => j.score !== null);
  const held = memorized
    .filter((j) => j.score >= STABLE_FROM && j.learnedPages * 2 >= j.totalPages)
    .sort((a, b) => b.score - a.score || a.juz - b.juz)[0];
  const weakest = [...memorized].sort((a, b) => a.score - b.score || a.juz - b.juz)[0];
  // Today's session may still come, so only days already past count; a past
  // make-up day kept outside the plan makes up for a missed goal day
  const pastGoalDays = days.filter((d) => d.planned && d.date < input.today).length;
  const keptBefore = days.filter((d) => d.kept && d.date < input.today).length;
  const missed = keptBefore < pastGoalDays;

  const strength: ParentStrength | null = held
    ? { kind: "HELD_JUZ", juz: held.juz }
    : input.newPagesThisWeek > 0
      ? { kind: "NEW_PAGES", pages: input.newPagesThisWeek }
      : null;

  const step: ParentStep =
    weakest && weakest.score < SOON_FROM
      ? { kind: "REVIEW_JUZ", juz: weakest.juz }
      : missed
        ? { kind: "COME_MORE" }
        : { kind: "KEEP_GOING" };

  return { kept, goal, rest: goal === 0 && days.some((d) => d.rest), strength, step };
}
