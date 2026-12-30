/**
 * Database Configuration
 *
 * Provides TypeORM configuration using ConfigService.
 * Uses snake_case naming strategy for database columns.
 */

import { join } from "path";

import { ConfigService } from "@nestjs/config";
import { TypeOrmModuleAsyncOptions } from "@nestjs/typeorm";
import { SnakeNamingStrategy } from "typeorm-naming-strategies";

import { UTC_CONNECTION } from "../common/utils/utc-clock";
import { UtcConnectionError, UtcDataSource } from "../common/utils/utc-connection";

export const typeOrmConfig: TypeOrmModuleAsyncOptions = {
  useFactory: (configService: ConfigService) => {
    // Determine environment inside factory for better testability
    const isProduction = configService.get<string>("NODE_ENV") === "production";

    return {
      type: "postgres",
      host: configService.getOrThrow<string>("DB_HOST"),
      port: configService.getOrThrow<number>("DB_PORT"),
      username: configService.getOrThrow<string>("DB_USER"),
      password: configService.getOrThrow<string>("DB_PASSWORD"),
      database: configService.getOrThrow<string>("DB_NAME"),

      // Entity configuration
      // We need to go up one level ('..') from 'config' to 'src' (or 'dist' in prod)
      entities: [
        join(
          __dirname,
          "..", 
          "**", 
          isProduction ? "*.entity.js" : "*.entity.ts"
        ),
      ],
      autoLoadEntities: true,

      // Migrations configuration
      migrations: [
        join(
          __dirname, 
          "..", 
          "migrations", 
          isProduction ? "*.js" : "*.ts"
        ),
      ],

      // Naming strategy: converts camelCase to snake_case
      namingStrategy: new SnakeNamingStrategy(),

      // Times are kept in UTC on both sides, whatever zone the machines run in
      extra: UTC_CONNECTION,
      // A connection in the wrong zone is refused at once, not retried
      toRetry: (error: Error) => !(error instanceof UtcConnectionError),

      // IMPORTANT: Never use synchronize in production!
      // Use migrations instead for schema changes
      synchronize: false,

      // Logging configuration
      // (no query or query-error lines: they print the values saved, such as
      // a password hash or a phone; errors still reach the app's own log)
      logging: isProduction ? false : ["warn", "schema", "migration"],
    };
  },
  inject: [ConfigService],
  // Connected, then checked before anything runs on it (the API's and the
  // scripts' start-up writes included): times are kept in UTC
  dataSourceFactory: (options) => new UtcDataSource(options!).initialize(),
};
