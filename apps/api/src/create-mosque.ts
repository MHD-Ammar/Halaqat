/**
 * Creates a mosque with its starter defaults and prints its id and invite code.
 *
 *   pnpm mosque:create "مسجد الرحمن"
 *
 * Staff then register with the invite code.
 */

import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";
import { MosquesService } from "./mosques/mosques.service";

async function main() {
  const name = process.argv.slice(2).join(" ").trim();
  if (!name) {
    console.error('Usage: pnpm mosque:create "Mosque name"');
    process.exit(1);
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error"] });
  try {
    const mosque = await app.get(MosquesService).create(name);
    console.log(JSON.stringify({ id: mosque.id, name: mosque.name, code: mosque.code }));
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
