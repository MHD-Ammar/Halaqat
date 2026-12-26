/**
 * The rules behind a parent's link to their child's weekly report: secret
 * links, 6-digit codes, a lock after wrong codes, and a "remember this
 * device" key. Pure functions, unit-tested.
 */

import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";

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

/** The Saturday (YYYY-MM-DD) that starts the week a date falls in: circles count the week from Saturday. */
export function weekStartSaturday(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const back = (date.getUTCDay() + 1) % 7; // Saturday = 6 → 0 days back
  date.setUTCDate(date.getUTCDate() - back);
  return date.toISOString().slice(0, 10);
}

/** The rate-limit key for opening a report: the link it opens */
export function parentTracker(body: unknown): string {
  const token = (body as { token?: unknown } | undefined)?.token;
  return `parent|${typeof token === "string" ? token.slice(0, 64) : ""}`;
}
