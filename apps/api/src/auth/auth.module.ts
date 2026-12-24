/**
 * Auth Module
 *
 * Provides JWT-based authentication and authorization.
 */

import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { DEFAULT_IPV6_SUBNET_PREFIX, normalizeIp, ThrottlerModule } from "@nestjs/throttler";

import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import {
  ACCOUNT_FACTOR,
  ACCOUNT_WINDOW_MS,
  accountTracker,
  LOGIN_ADDRESS_FACTOR,
  LOGIN_WINDOW_MS,
  loginThrottleLimit,
  loginTracker,
} from "../common/utils/http-config";
import { MosquesModule } from "../mosques/mosques.module";
import { StudentsModule } from "../students/students.module";
import { UsersModule } from "../users/users.module";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { TOO_MANY_ATTEMPTS } from "../common/errors/error-messages";

@Module({
  imports: [
    UsersModule,
    MosquesModule,
    StudentsModule,
    PassportModule.register({ defaultStrategy: "jwt" }),
    // Login and sign-up limits, used only by the routes with ThrottlerGuard:
    // per account per address, a wider one per address on each route, and one
    // per account from all addresses together
    ThrottlerModule.forRootAsync({
      useFactory: (configService: ConfigService) => {
        const limit = loginThrottleLimit({ LOGIN_THROTTLE_LIMIT: configService.get<string>("LOGIN_THROTTLE_LIMIT") });
        return {
          throttlers: [
            {
              ttl: LOGIN_WINDOW_MS,
              limit,
              // Same address grouping as the per-address limit (an IPv6 /64 is one address)
              getTracker: (req: Record<string, unknown>) =>
                loginTracker(
                  typeof req.ip === "string" ? normalizeIp(req.ip, DEFAULT_IPV6_SUBNET_PREFIX) : undefined,
                  req.body,
                ),
            },
            { name: "address", ttl: LOGIN_WINDOW_MS, limit: limit * LOGIN_ADDRESS_FACTOR },
            {
              name: "account",
              ttl: ACCOUNT_WINDOW_MS,
              limit: limit * ACCOUNT_FACTOR,
              getTracker: (req: Record<string, unknown>) => accountTracker(req.body),
            },
          ],
          errorMessage: TOO_MANY_ATTEMPTS,
        };
      },
      inject: [ConfigService],
    }),
    JwtModule.registerAsync({
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>("JWT_SECRET"),
        signOptions: {
          expiresIn: configService.get<string>("JWT_EXPIRATION", "1d") as any,
        },
      }),
      inject: [ConfigService],
    }),
  ],
  providers: [AuthService, JwtStrategy],
  controllers: [AuthController],
  exports: [AuthService],
})
export class AuthModule {}
