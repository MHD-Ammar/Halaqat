/** The code the API gives a request whose checks failed */
export const VALIDATION_FAILED = "VALIDATION_FAILED";

/**
 * The messages of the request checks that failed, once each, as the API lists
 * them in an error's details (only a failed request check lists its parts).
 * The API and the app read them the same way, to say each known one.
 */
export function failedCheckMessages(code: unknown, details: unknown): string[] {
  if (code !== VALIDATION_FAILED || !Array.isArray(details)) return [];
  return [...new Set(details.filter((part): part is string => typeof part === "string"))];
}
