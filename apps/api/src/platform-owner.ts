/**
 * Makes an existing staff account the platform owner, who approves mosques
 * that sign up from the web (or takes that away with --remove).
 *
 *   pnpm platform-owner you@example.com             (local)
 *   node dist/platform-owner.js you@example.com      (in the API container)
 *   pnpm platform-owner you@example.com --remove
 */

/* eslint-disable no-console -- a command-line script that prints its result */
import "./common/utils/utc-clock";
import { DataSource } from "typeorm";

import { normalizeEmail } from "./common/utils/email";
import { closeScriptApp, openScriptApp, printError } from "./common/utils/script-context";
import { User } from "./users/entities/user.entity";

async function main() {
  const args = process.argv.slice(2);
  const remove = args.includes("--remove");
  const email = args.find((a) => !a.startsWith("--"));
  if (!email) {
    console.error("Usage: pnpm platform-owner you@example.com [--remove]");
    process.exit(1);
  }
  const app = await openScriptApp(["error"]);
  try {
    const users = app.get(DataSource).getRepository(User);
    const result = await users.update({ email: normalizeEmail(email) }, { isPlatformOwner: !remove });
    if (!result.affected) {
      console.error(`No account with the email ${email}. Make the account first, then run this again.`);
      process.exitCode = 1;
      return;
    }
    console.log(remove ? `${email} is no longer the platform owner.` : `${email} is now the platform owner.`);
  } finally {
    await closeScriptApp(app);
  }
}

main().catch((error: unknown) => {
  printError(error);
  process.exit(1);
});
