import { createHash } from "crypto";

import { SAVE_KEY_PATTERN } from "@halaqat/types";
import { HttpException } from "@nestjs/common";

import { databaseCode } from "../utils/error-log";


/** The methods a save key is kept for: the ones that change something */
export const SAVE_METHODS: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH", "DELETE"]);


/**
 * How long an unanswered save counts as still on its way, unless it ended
 * already: far longer than any save takes (the server stopped under one older)
 */
export const SAVE_ON_ITS_WAY_MS = 15 * 60 * 1000;

/**
 * Database failures that undo the statement they happen in: a deadlock, a lock
 * wait, a clash, a missing or unknown reference, and a value that doesn't fit
 */
const UNDONE_BY_DATABASE: ReadonlySet<string> = new Set(["40P01", "40001", "55P03", "23505", "23503", "23502", "22001", "22P02", "22007", "22003", "22008"]);

/**
 * Whether a failed save surely made nothing, so its key may be used again:
 * the server refused it (a 4xx), or the database undid its one write (a
 * @SaveOnce() route makes its save in one write or one transaction)
 */
export function refusedBeforeMade(error: unknown): boolean {
  if (error instanceof HttpException) return error.getStatus() < 500;
  const code = databaseCode(error);
  return code !== undefined && UNDONE_BY_DATABASE.has(code);
}

export const isSaveKey = (value: string): boolean => SAVE_KEY_PATTERN.test(value);

/** A short fingerprint of a save: the same method, address, body and mosque give the same one */
export function saveFingerprint(method: string, url: string, body: unknown, mosqueId: string | null): string {
  return createHash("sha256")
    .update(JSON.stringify([method.toUpperCase(), url, body ?? null, mosqueId]))
    .digest("hex");
}
