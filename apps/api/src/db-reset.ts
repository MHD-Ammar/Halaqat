/**
 * Database Reset and Seed Script
 *
 * Empties the database named in the repo-root .env, runs the committed
 * migrations and loads the demo data. It never generates a migration: new
 * migrations come only from `migration:generate` after an entity change.
 *
 * Usage: pnpm db:reset (from the repo root or apps/api)
 */

import { execSync } from "child_process";

import * as dotenv from "dotenv";

dotenv.config({ path: "../../.env" });

function run(command: string) {
  execSync(command, { stdio: "inherit", cwd: __dirname });
}

function resetDatabase() {
  console.log("\n🔄 Database Reset Script\n");
  console.log("═══════════════════════════════════════════\n");

  if (process.env.NODE_ENV === "production") {
    console.error("❌ Refusing to reset: NODE_ENV is production. This script deletes every table.");
    process.exit(1);
  }

  try {
    console.log(`1️⃣  Dropping all tables in ${process.env.DB_NAME}...`);
    run('pnpm typeorm query "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"');
    run("pnpm typeorm query 'create extension if not exists \"uuid-ossp\"'");
    console.log("   ✓ Tables dropped\n");

    console.log("2️⃣  Running migrations...");
    run("pnpm migration:run");
    console.log("   ✓ Migrations complete\n");

    console.log("3️⃣  Seeding database...\n");
    run("pnpm seed");

    console.log("\n🎉 Database reset complete! Start the app with 'pnpm dev'.\n");
  } catch (error) {
    console.error("\n❌ Reset failed:", error);
    process.exit(1);
  }
}

resetDatabase();
