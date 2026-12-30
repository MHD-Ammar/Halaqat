/**
 * Prints an error for a command-line script (see script-context.ts), as the
 * API logs one (see error-log.ts): never the values a database error carries.
 */

import { errorLines } from "./error-log";

export { errorLines };

/** Prints an error as errorLines gives it */
export function printError(error: unknown): void {
  for (const line of errorLines(error)) console.error(line);
}
