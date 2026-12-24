/**
 * Halaqat API - Main Entry Point
 *
 * This is the main bootstrap file for the NestJS application.
 * The API runs on port 3001 to avoid conflicts with the web frontend.
 */

import { Logger, ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { SwaggerModule, DocumentBuilder } from "@nestjs/swagger";
import type { NextFunction, Request, Response } from "express";
import helmet from "helmet";

import { AppModule } from "./app.module";
import { ERROR_CODES } from "./common/errors/error-codes";
import { KNOWN_MESSAGES_AR, PROXY_NOT_SET_UP } from "./common/errors/error-messages";
import { GlobalExceptionFilter } from "./common/filters";
import {
  corsOrigins,
  isLocalNetworkAddress,
  listenHost,
  proxyMisconfigured,
  proxySetupDeclared,
  proxyTrustIsSafe,
  swaggerEnabled,
  trustProxySetting,
} from "./common/utils/http-config";

/**
 * Bootstrap the NestJS application
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const logger = new Logger("Bootstrap");

  // CORS: FRONTEND_URL (comma-separated), plus localhost:3000 outside production.
  // First, so every answer below (the proxy guard too) can reach the web app
  app.enableCors({
    origin: corsOrigins(process.env),
    credentials: true,
  });

  // Behind a reverse proxy, read the client address from it so the login limit counts per user
  if (process.env.NODE_ENV === "production" && !proxySetupDeclared(process.env)) {
    logger.error("Set TRUST_PROXY: 1 behind nginx (with LISTEN_HOST or API_BIND=127.0.0.1), 0 if nothing is in front");
    process.exit(1);
  }
  const trustProxy = trustProxySetting(process.env);
  const trustOn = trustProxy !== undefined && proxyTrustIsSafe(process.env);
  if (trustOn) {
    app.set("trust proxy", trustProxy);
  } else if (trustProxy !== undefined) {
    // Anyone reaching the API directly could then pick their own address and skip the login limit
    logger.error(
      "TRUST_PROXY is ignored: in production only the proxy may reach the API (LISTEN_HOST=127.0.0.1, or API_BIND=127.0.0.1 with Docker)",
    );
  }
  if (process.env.NODE_ENV === "production") {
    // Behind a proxy that isn't set up, every user shares the proxy's address,
    // so anyone could lock others out of login: refuse calls that come through
    // a local proxy until it is set up, rather than run with that open. A user
    // reaching the API directly is served even if their network adds proxy headers.
    let logged = false;
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (!isLocalNetworkAddress(req.socket.remoteAddress) || !proxyMisconfigured(req.headers, trustOn)) return next();
      if (!logged) {
        logged = true;
        logger.error(
          "Proxied requests are refused: set TRUST_PROXY, LISTEN_HOST or API_BIND, and have nginx send X-Forwarded-For (see .env.example)",
        );
      }
      res.status(503).json({
        statusCode: 503,
        code: ERROR_CODES.INTERNAL_ERROR,
        message: PROXY_NOT_SET_UP,
        messageAr: KNOWN_MESSAGES_AR[PROXY_NOT_SET_UP],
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

bootstrap();
