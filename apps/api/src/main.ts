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
import { GlobalExceptionFilter } from "./common/filters";
import { corsOrigins, listenHost, proxyTrustIsSafe, swaggerEnabled, trustProxySetting } from "./common/utils/http-config";

/**
 * Bootstrap the NestJS application
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const logger = new Logger("Bootstrap");

  // Behind a reverse proxy, read the client address from it so the login limit counts per user
  const trustProxy = trustProxySetting(process.env);
  if (trustProxy !== undefined && !proxyTrustIsSafe(process.env)) {
    // Anyone reaching the API directly could then pick their own address and skip the login limit
    logger.error(
      "TRUST_PROXY is ignored: in production only the proxy may reach the API (LISTEN_HOST=127.0.0.1, or API_BIND=127.0.0.1 with Docker)",
    );
  } else if (trustProxy !== undefined) {
    app.set("trust proxy", trustProxy);
  } else if (process.env.NODE_ENV === "production") {
    // A proxy in front without TRUST_PROXY makes every user share the proxy's
    // address, so one login limit would cover everyone: say so once.
    let warned = false;
    app.use((req: Request, _res: Response, next: NextFunction) => {
      if (!warned && req.headers["x-forwarded-for"]) {
        warned = true;
        logger.warn("Requests come through a proxy but TRUST_PROXY is not set: set it so login limits count per user");
      }
      next();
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

  // CORS: FRONTEND_URL (comma-separated), plus localhost:3000 outside production
  app.enableCors({
    origin: corsOrigins(process.env),
    credentials: true,
  });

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
