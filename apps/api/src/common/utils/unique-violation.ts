import { QueryFailedError } from "typeorm";

/**
 * Whether a save failed on a unique index, optionally on one table and column
 * (Postgres error 23505). Used where two requests at once can both pass a
 * "is it taken?" check before saving.
 */
export function isUniqueViolation(error: unknown, table?: string, column?: string): boolean {
  if (!(error instanceof QueryFailedError)) return false;
  const driverError = error.driverError as { code?: string; table?: string; detail?: string };
  if (driverError.code !== "23505") return false;
  if (table && driverError.table !== table) return false;
  return !column || (driverError.detail ?? "").includes(`(${column})`);
}
