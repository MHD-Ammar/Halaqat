/**
 * Whether this process is a command-line script (seed, mosque:create...)
 * running the app (see script-context.ts): timed jobs, like the league job,
 * skip their runs then. A flag in memory, set only by the script itself, so
 * nothing in the environment can switch the API's jobs off; a file of its
 * own, so a job can read it without importing the whole app.
 */
let inScript = false;

export function markInScript(): void {
  inScript = true;
}

export function isInScript(): boolean {
  return inScript;
}
