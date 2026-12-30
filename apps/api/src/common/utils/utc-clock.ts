/**
 * The API runs its clock in UTC, as its database connection does: timestamp
 * columns have no zone, and the driver reads and writes them in the process's
 * zone, so both sides must agree whatever zone the machine is set to. Mosque
 * days are worked out from UTC with each mosque's own time zone.
 *
 * Imported by every entry point that talks to the database (the API, the
 * scripts and the data sources) before any of its own code runs. Setting
 * process.env.TZ takes effect at once (Node 13 and later), so only local times
 * made before this line would be in the machine's zone.
 */
process.env.TZ = "UTC";

/**
 * Each connection asks for UTC when it starts. A connection pooler in front of
 * the database (when the app goes live) must pass this through, or the
 * database's own default zone must be UTC instead.
 */
export const UTC_CONNECTION = { options: "-c timezone=UTC" } as const;
