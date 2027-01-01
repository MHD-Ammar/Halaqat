/**
 * Lists the reminders that would go at a moment (now, or the ISO time given),
 * one line per student: a dry run that sends nothing and marks nothing.
 *
 *   pnpm reminders:due [2027-01-10T13:00:00Z]    (local)
 *   node dist/reminders-due.js [time]             (in the API container)
 */

/* eslint-disable no-console -- a command-line script that prints its result */
import "./common/utils/utc-clock";

import { closeScriptApp, openScriptApp, printError } from "./common/utils/script-context";
import { RemindersService } from "./reminders/reminders.service";

async function main() {
  const at = process.argv[2] ? new Date(process.argv[2]) : new Date();
  if (Number.isNaN(at.getTime())) throw new Error(`Not a time: ${process.argv[2]}`);
  const app = await openScriptApp(["error"]);
  try {
    for (const due of await app.get(RemindersService).dueAt(at)) {
      console.log(`${due.studentId} ${due.kind} ${due.today}`);
    }
  } finally {
    await closeScriptApp(app);
  }
}

main().catch((error: unknown) => {
  printError(error);
  process.exit(1);
});
