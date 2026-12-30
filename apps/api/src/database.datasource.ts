/**
 * TypeORM Data Source Configuration
 *
 * This file is serving as the single source of truth for TypeORM CLI
 * in both development (ts-node) and production (node dist/...).
 */

import { join } from "path";

import * as dotenv from "dotenv";
import { DataSourceOptions } from "typeorm";
import { SnakeNamingStrategy } from "typeorm-naming-strategies";

import { UTC_CONNECTION } from "./common/utils/utc-clock";
import { UtcDataSource } from "./common/utils/utc-connection";
import { RecitationMistake, StudentMushafState } from "./mushaf";

// Load environment variables from root .env if running locally
// In production/Docker, these will be provided by the environment
dotenv.config({ path: "../../.env" });

const options: DataSourceOptions = {
  type: "postgres",
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || "5432", 10),
  username: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,

  // Entities and Migrations
  // Using __dirname ensures it works relative to this file's location
  // whether it is in src/ (dev) or dist/ (prod)
  entities: [
    RecitationMistake,
    StudentMushafState,
    join(__dirname, "**/*.entity{.ts,.js}"),
  ],
  migrations: [join(__dirname, "migrations/*{.ts,.js}")],

  // Naming strategy
  namingStrategy: new SnakeNamingStrategy(),

  // Times are kept in UTC, as the app's own connection keeps them
  extra: UTC_CONNECTION,

  // Logging
  // (no query lines from the logger, which print the values saved; the CLI
  // still prints a failed migration's whole error, so migrations pass no
  // personal values)
  logging: process.env.NODE_ENV === "development" ? ["warn", "schema", "migration"] : false,
};

// Migrations refuse a connection not in UTC, as the app does
export default new UtcDataSource(options);
