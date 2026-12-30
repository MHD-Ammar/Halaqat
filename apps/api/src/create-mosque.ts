/**
 * Creates a mosque with its starter defaults and prints its id and invite code.
 *
 *   pnpm mosque:create "مسجد الرحمن"                 (local)
 *   node dist/create-mosque.js "مسجد الرحمن"          (in the API container)
 *
 * To also create the mosque's first admin, export these first (all four are
 * required). Type the password with `read -s` so it stays out of the shell
 * history:
 *
 *   export ADMIN_EMAIL=admin@example.com ADMIN_NAME="أبو محمد" ADMIN_PHONE=0999999999
 *   read -s ADMIN_PASSWORD && export ADMIN_PASSWORD   (at least 8 characters)
 *
 * With Docker, pass them into the container:
 *
 *   docker exec -e ADMIN_EMAIL -e ADMIN_NAME -e ADMIN_PHONE -e ADMIN_PASSWORD \
 *     halaqat_api node dist/create-mosque.js "مسجد الرحمن"
 *
 * Other staff then register with the invite code.
 * Exit code 2 means the mosque was made (its line above is printed) but the
 * app didn't close cleanly: don't run it again, or a second mosque is made.
 */

/* eslint-disable no-console -- a command-line script that prints its result */
import "./common/utils/utc-clock";
import { UserRole } from "@halaqat/types";
import { HttpException } from "@nestjs/common";
import { plainToInstance } from "class-transformer";
import { validateSync } from "class-validator";

import { isInstance } from "./common/utils/error-log";
import { closeScriptApp, openScriptApp, printError } from "./common/utils/script-context";
import { MosquesService } from "./mosques/mosques.service";
import { CreateUserDto } from "./users/dto/create-user.dto";
import { UsersService } from "./users/users.service";

interface FirstAdmin {
  email: string;
  password: string;
  fullName: string;
  phoneNumber: string;
}

/** The first admin from ADMIN_* variables, none when ADMIN_EMAIL is unset, or an error message. */
function firstAdminFromEnv(env: NodeJS.ProcessEnv): FirstAdmin | null | string {
  const email = env.ADMIN_EMAIL?.trim();
  if (!email) return null;
  const password = env.ADMIN_PASSWORD ?? "";
  const fullName = env.ADMIN_NAME?.trim() ?? "";
  const phoneNumber = env.ADMIN_PHONE?.trim() ?? "";
  // A first admin needs a longer password than the usual minimum
  if (password.length < 8) return "ADMIN_PASSWORD must be at least 8 characters";
  // The same rules as a user an admin adds, so login accepts this email too
  const errors = validateSync(plainToInstance(CreateUserDto, { email, password, fullName, phoneNumber }));
  const first = errors[0]?.constraints && Object.values(errors[0].constraints)[0];
  if (first) return `ADMIN_* is not valid: ${first}`;
  return { email, password, fullName, phoneNumber };
}

async function main() {
  const name = process.argv.slice(2).join(" ").trim();
  if (!name) {
    console.error('Usage: pnpm mosque:create "Mosque name"');
    process.exit(1);
  }
  const admin = firstAdminFromEnv(process.env);
  if (typeof admin === "string") {
    console.error(admin);
    process.exit(1);
  }
  if (admin === null) {
    console.warn("No ADMIN_EMAIL: the mosque is made without an admin (with Docker, pass the ADMIN_* variables with -e)");
  }

  const app = await openScriptApp(["error"]);
  try {
    const users = app.get(UsersService);
    let adminEmail: string | undefined;
    // The mosque and its admin are saved together: a taken email (in any letter
    // case) makes users.create throw, which leaves no mosque
    const mosque = await app.get(MosquesService).create(name, async (manager, created) => {
      if (!admin) return;
      adminEmail = (await users.create({ ...admin, role: UserRole.ADMIN, mosqueId: created.id }, manager)).email;
    });
    console.log(
      JSON.stringify({ id: mosque.id, name: mosque.name, code: mosque.code, ...(adminEmail ? { adminEmail } : {}) }),
    );
  } finally {
    await closeScriptApp(app);
  }
}

main().catch((error: unknown) => {
  // A refusal the app explains (a taken email...) needs only its words; anything else its stack
  if (isInstance(error, HttpException)) console.error(error.message);
  else printError(error);
  process.exit(1);
});
