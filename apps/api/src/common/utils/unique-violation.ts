import { QueryFailedError } from "typeorm";

import { databaseCode, isInstance } from "./error-log";

/**
 * Whether a save failed on a unique index, optionally on one table and column
 * (Postgres error 23505). Used where two requests at once can both pass a
 * "is it taken?" check before saving. It never throws (a broken error is no
 * unique violation), so a caller's catch keeps the real error.
 */
export function isUniqueViolation(error: unknown, table?: string, column?: string): boolean {
  if (!isInstance(error, QueryFailedError) || databaseCode(error) !== "23505") return false;
  try {
    const driverError = error.driverError as { table?: string; detail?: string };
    if (table && driverError.table !== table) return false;
    return !column || (driverError.detail ?? "").includes(`(${column})`);
  } catch {
    return false;
  }
}
