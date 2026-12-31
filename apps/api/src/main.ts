/**
 * Halaqat API - Main Entry Point
 *
 * This is the main bootstrap file for the NestJS application.
 * The API runs on port 3001 to avoid conflicts with the web frontend.
 */

import "./common/utils/utc-clock";
import { readFileSync } from "fs";

import { SAVE_ENDED_HEADER, SAVE_REPLAYED_HEADER } from "@halaqat/types";
import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";

import { AppModule } from "./app.module";
import { ERROR_CODES } from "./common/errors/error-codes";
import { arabicMessage, PROXY_NOT_SET_UP } from "./common/errors/error-messages";
import { GlobalExceptionFilter } from "./common/filters";
import { databaseDetail, stackWithCauses } from "./common/utils/error-log";
import {
  corsOrigins,
  defaultGatewayFromRoutes,
  directSetupContradicted,
  isLocalNetworkAddress,
  listenHost,
  proxyMisconfigured,
  proxySetupDeclared,
  proxyTrustIsSafe,
  swaggerEnabled,
  trustProxySetting,
  trustsDockerGateway,
  trustThroughGateway,
} from "./common/utils/http-config";

/**
 * Bootstrap the NestJS application
 */
async function bootstrap(): Promise<void> {
  // abortOnError off: a start failure reaches the safe log below (a module that
  // can't be built is also printed by Nest itself first, message included)
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { abortOnError: false });
  const logger = new Logger("Bootstrap");
  // On a stop signal, let the app's shutdown steps run (the badge checks still running finish first)
  app.enableShutdownHooks();

  // CORS: FRONTEND_URL (comma-separated), plus localhost:3000 outside production.
  // First, so every answer below (the proxy guard too) can reach the web app
  app.enableCors({
    origin: corsOrigins(process.env),
    credentials: true,
    // (the app reads whether a save's answer was given back from the same save made earlier, and
    // whether a failed save's claim ended unanswered)
    exposedHeaders: [SAVE_REPLAYED_HEADER, SAVE_ENDED_HEADER],
  });

  // Behind a reverse proxy, read the client address from it so the login limit counts per user
  if (process.env.NODE_ENV === "production" && !proxySetupDeclared(process.env)) {
    logger.error("Set TRUST_PROXY: 1 behind nginx (with LISTEN_HOST or API_BIND=127.0.0.1), 0 if nothing is in front");
    process.exit(1);
  }
  if (process.env.NODE_ENV === "production" && directSetupContradicted(process.env)) {
    logger.error("TRUST_PROXY=0 but only a local proxy can reach the API: set TRUST_PROXY=1 behind nginx");
    process.exit(1);
  }
  const trustProxy = trustProxySetting(process.env);
  if (trustProxy !== undefined && !proxyTrustIsSafe(process.env)) {
    // Anyone reaching the API directly could then pick their own address and skip the login limit
    logger.error(
      "TRUST_PROXY needs the API reachable only through the proxy: set LISTEN_HOST=127.0.0.1, or API_BIND=127.0.0.1 with Docker",
    );
    process.exit(1);
  }
  if (trustProxy !== undefined && trustsDockerGateway(process.env)) {
    // In Docker only the host's nginx, through the gateway, may name the client
    const gateway = defaultGatewayFromRoutes(readRoutes());
    if (!gateway) {
      logger.error("TRUST_PROXY with API_BIND needs the container's gateway, and none was found");
      process.exit(1);
    }
    app.set("trust proxy", trustThroughGateway(trustProxy, gateway));
  } else if (trustProxy !== undefined) {
    app.set("trust proxy", trustProxy);
  }
  if (process.env.NODE_ENV === "production") {
    // A proxy that isn't set up (one that doesn't send X-Forwarded-For, or one
    // in front of an API told TRUST_PROXY=0) makes every user share its address,
    // so anyone could lock others out of login: refuse its calls until it is
    // set up, rather than run with that open.
    let logged = false;
    app.use((req: Request, res: Response, next: NextFunction) => {
      // A local call whose X-Forwarded-For wasn't trusted (req.ip is still the
      // proxy's own address) comes from a proxy the API isn't set up for, as
      // does one that sends no address while TRUST_PROXY is set
      const misconfigured = req.headers["x-forwarded-for"]
        ? req.ip === req.socket.remoteAddress
        : trustProxy !== undefined && proxyMisconfigured(req.headers);
      if (!isLocalNetworkAddress(req.socket.remoteAddress) || !misconfigured) return next();
      if (!logged) {
        logged = true;
        logger.error("Proxied requests are refused: set TRUST_PROXY=1 and have nginx send X-Forwarded-For (see .env.example)");
      }
      res.status(503).json({
        statusCode: 503,
        code: ERROR_CODES.INTERNAL_ERROR,
        message: PROXY_NOT_SET_UP,
        messageAr: arabicMessage(PROXY_NOT_SET_UP, ERROR_CODES.INTERNAL_ERROR),
      });
    });
  }

  // Standard security headers. Swagger UI needs inline scripts, so no CSP while it is served;
  // the web app on another port or subdomain of the same site may read API responses.
  const docsOn = swaggerEnabled(process.env);
  app.use(
    helmet({
      contentSecurityPolicy: docsOn ? false : undefined,
      crossOriginResourcePolicy: { policy: "same-site" },
    }),
  );

  // Configure port (3001 to avoid conflict with Next.js on 3000)
  const port = process.env.PORT || 3001;

  // Global exception filter for consistent error responses
  app.useGlobalFilters(new GlobalExceptionFilter());

  // Global validation pipe for DTO validation
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // Strip non-whitelisted properties
      forbidNonWhitelisted: true, // Throw error on unknown properties
      transform: true, // Auto-transform payloads to DTO instances
      forbidUnknownValues: true, // Reject bodies that aren't plain objects
      validationError: { target: false, value: false }, // Never echo input back
    }),
  );

  // Global prefix for all routes
  app.setGlobalPrefix("api");

  // Swagger/OpenAPI docs: off in production unless SWAGGER_ENABLED=true
  if (docsOn) setupSwagger(app);

  const host = listenHost(process.env);
  if (host) await app.listen(port, host);
  else await app.listen(port);
  logger.log(`🚀 Halaqat API is running on: http://localhost:${port}/api`);
  if (docsOn) logger.log(`📚 Swagger docs available at: http://localhost:${port}/api/docs`);
}

function setupSwagger(app: NestExpressApplication): void {
  const config = new DocumentBuilder()
    .setTitle("Halaqat API")
    .setDescription("Quran Circle Management System - REST API Documentation")
    .setVersion("1.0")
    .addBearerAuth(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        name: "Authorization",
        description: "Enter JWT token",
        in: "header",
      },
      "JWT-auth",
    )
    .addTag("Auth", "Authentication endpoints")
    .addTag("Users", "User management")
    .addTag("Circles", "Quran circles management")
    .addTag("Students", "Student management")
    .addTag("Sessions", "Daily session management")
    .addTag("Progress", "Recitation progress tracking")
    .addTag("Points", "Gamification points system")
    .addTag("Curriculum", "Quran curriculum data")
    .addTag("Analytics", "Statistics and analytics")
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup("api/docs", app, document, {
    swaggerOptions: {
      persistAuthorization: true,
    },
  });
}

/** The kernel's routing table, empty where it can't be read. */
function readRoutes(): string {
  try {
    return readFileSync("/proc/net/route", "utf8");
  } catch {
    return "";
  }
}

bootstrap().catch((error: unknown) => {
  // Logged the safe way: an unhandled rejection would print every field of a database error
  new Logger("Bootstrap").error(`Start-up failed${databaseDetail(error)}`, stackWithCauses(error));
  process.exit(1);
});
