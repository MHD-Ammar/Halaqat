/**
 * Creates a mosque with its starter defaults and prints its id and invite code.
 *
 *   pnpm mosque:create "مسجد الرحمن"                 (local)
 *   node dist/create-mosque.js "مسجد الرحمن"          (in the API container)
 *
 * To also create the mosque's first admin, set these first (the password stays
 * out of the shell history and the process list):
 *
 *   ADMIN_EMAIL=admin@example.com ADMIN_NAME="أبو محمد" ADMIN_PHONE=0999999999
 *   ADMIN_PASSWORD=...   (at least 8 characters)
 *
 * Other staff then register with the invite code.
 */

/* eslint-disable no-console -- a command-line script that prints its result */
import { UserRole } from "@halaqat/types";
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";
import { MosquesService } from "./mosques/mosques.service";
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
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "ADMIN_EMAIL is not an email address";
  if (password.length < 8) return "ADMIN_PASSWORD must be at least 8 characters";
  if (fullName.length < 2) return "ADMIN_NAME must be at least 2 characters";
  return { email: email.toLowerCase(), password, fullName, phoneNumber: env.ADMIN_PHONE?.trim().slice(0, 20) ?? "" };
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

  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error"] });
  try {
    const users = app.get(UsersService);
    // Check the email before making the mosque, so a taken email leaves nothing behind
    if (admin && (await users.findByEmail(admin.email))) {
      throw new Error(`ADMIN_EMAIL ${admin.email} is already registered`);
    }
    const mosque = await app.get(MosquesService).create(name);
    const user = admin ? await users.create({ ...admin, role: UserRole.ADMIN, mosqueId: mosque.id }) : null;
    console.log(
      JSON.stringify({ id: mosque.id, name: mosque.name, code: mosque.code, ...(user ? { adminEmail: user.email } : {}) }),
    );
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
