/**
 * The app as the command-line scripts (seed, mosque:create, ...) open and close
 * it. A failure to start says why and ends the script (Nest may have printed
 * it already: a repeated error beats a missing one); the script's own copy of
 * the app runs no timed job (see in-script.ts); a close that fails, hangs or
 * leaves the database open never hides the script's own error, and ends the
 * script with exit code 2: done, but not closed cleanly. Errors the script
 * prints are printed as the API logs them (see print-error.ts): never the
 * values a database error carries, like a password hash or a phone being
 * saved. A module that can't be built is also printed by Nest itself,
 * message included; a start-up hook's failure only by printError.
 */

import { INestApplicationContext, LogLevel } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { DataSource } from "typeorm";

import { markInScript } from "./in-script";
import { printError } from "./print-error";
import { AppModule } from "../../app.module";

export { printError };

/** The exit code of a script whose work is done but whose app didn't close cleanly */
export const CLOSE_FAILED = 2;

/** How long a script waits for the app to close before it ends as failed */
const CLOSE_WAIT_MS = 10_000;

export async function openScriptApp(logger?: LogLevel[]): Promise<INestApplicationContext> {
  markInScript();
  try {
    return await NestFactory.createApplicationContext(AppModule, { abortOnError: false, ...(logger ? { logger } : {}) });
  } catch (error) {
    // Nest prints a module that can't be built, but not a start-up hook's
    // failure: say why either way, with its stack (a repeated line beats none)
    printError(error);
    process.exit(1);
  }
}

export async function closeScriptApp(app: INestApplicationContext): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  let timedOut = false;
  const hung = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      timedOut = true;
      reject(new Error(`the app didn't close within ${CLOSE_WAIT_MS / 1000} seconds`));
    }, CLOSE_WAIT_MS);
  });
  try {
    // A close that rejects after the wait is over is printed safely, not left
    // unhandled (only in the second before the script ends)
    const closing = app.close();
    closing.catch((error: unknown) => {
      if (!timedOut) return;
      console.error("Closing the app failed after the wait:");
      printError(error);
    });
    await Promise.race([closing, hung]);
    // Nest's TypeORM module catches a failed close and only logs it: check it closed
    if (app.get(DataSource, { strict: false }).isInitialized) throw new Error("the database connection is still open");
  } catch (error) {
    console.error("Closing the app failed:");
    printError(error);
    if (!process.exitCode) process.exitCode = CLOSE_FAILED;
    // A half-closed app (a pool, a timer) could keep the script running
    setTimeout(() => process.exit(), 1000).unref();
  } finally {
    clearTimeout(timer);
  }
}
