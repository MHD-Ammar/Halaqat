/** Largest page size a `?limit=` may ask for. */
export const MAX_QUERY_LIMIT = 200;

/** Largest `?page=`, so the row offset stays a safe whole number. */
export const MAX_QUERY_PAGE = 1_000_000;

/**
 * Reads a whole-number query value such as `?page=` or `?limit=`: a number
 * from 1 to `max`, or `fallback` when it is missing, not a whole number or below 1.
 */
export function queryInt(raw: string | undefined, fallback: number, max = Number.MAX_SAFE_INTEGER): number {
  if (!/^\d+$/.test(raw ?? "")) return fallback;
  const n = Number(raw);
  if (n < 1) return fallback;
  return Number.isSafeInteger(n) ? Math.min(n, max) : max;
}
