/**
 * The check that the database connection keeps times in UTC (see utc-clock.ts).
 */

import { DataSource } from "typeorm";

/** The connection runs in another zone: retrying won't help */
export class UtcConnectionError extends Error {
  override name = "UtcConnectionError";
}

/**
 * Refuses to go on when the database connection doesn't run in UTC (a pooler
 * that drops UTC_CONNECTION, say): timestamps would be stored off by the
 * zone's offset, and days and badges read wrong, with no error anywhere.
 * Postgres says whether its zone is at UTC's time in winter and in summer
 * alike, whatever the zone's name (UTC, Etc/Universal, Africa/Abidjan, UTC0).
 * UtcDataSource runs it as it connects, before anything is written (the
 * app's start-up writes and migrations). It checks one connection; setting
 * the database's own zone to UTC (see .env.example) keeps every later one
 * right too.
 */
export async function assertUtcConnection(db: { query: (sql: string) => Promise<unknown> }): Promise<void> {
  const [row] = (await db.query(
    `SELECT current_setting('TimeZone') AS zone,
            extract(timezone FROM '2026-01-15 12:00:00+00'::timestamptz) = 0
        AND extract(timezone FROM '2026-07-15 12:00:00+00'::timestamptz) = 0 AS utc`,
  )) as Array<{ zone: string; utc: boolean }>;
  // No answer says nothing about the zone: an ordinary error, retried like a lost connection
  if (!row) throw new Error("Couldn't read the database connection's time zone (the check got no answer)");
  if (!row.utc) {
    throw new UtcConnectionError(
      `The database connection runs in "${row.zone}", not UTC: pass UTC_CONNECTION through, or set the database's zone to UTC`,
    );
  }
}

/** A data source that refuses, as it connects, a connection not in UTC */
export class UtcDataSource extends DataSource {
  override async initialize(): Promise<this> {
    await super.initialize();
    try {
      await assertUtcConnection(this);
    } catch (error) {
      // The refusal is the reason given, even if closing fails too
      await this.destroy().catch(() => undefined);
      throw error;
    }
    return this;
  }
}
