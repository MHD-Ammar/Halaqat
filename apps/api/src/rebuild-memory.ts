/**
 * Rebuilds how well every student holds each page (page_memory) from the
 * recitations. Run it after a change to the stability rules, or once on a
 * database that had recitations before page_memory existed.
 *
 *   pnpm memory:rebuild                    (local)
 *   node dist/rebuild-memory.js            (in the API container)
 */

/* eslint-disable no-console -- a command-line script that prints its result */
import { NestFactory } from "@nestjs/core";

import { AppModule } from "./app.module";
import { MemoryService } from "./memory/memory.service";

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ["error"] });
  try {
    const students = await app.get(MemoryService).rebuildAll();
    console.log(`Page stability rebuilt for ${students} students.`);
  } finally {
    await app.close();
  }
}

void main();
