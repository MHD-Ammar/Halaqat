/**
 * Auth Module
 *
 * Provides JWT-based authentication and authorization.
 */

import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ThrottlerModule } from "@nestjs/throttler";

import { AuthController } from "./auth.controller";
import { AuthService } from "./auth.service";
import { LOGIN_WINDOW_MS, loginThrottleLimit } from "../common/utils/http-config";
import { MosquesModule } from "../mosques/mosques.module";
import { StudentsModule } from "../students/students.module";
import { UsersModule } from "../users/users.module";
import { JwtStrategy } from "./strategies/jwt.strategy";
import { TOO_MANY_LOGINS } from "../common/errors/error-messages";

@Module({
  imports: [
    UsersModule,
    MosquesModule,
    StudentsModule,
    PassportModule.register({ defaultStrategy: "jwt" }),
    // Login tries per address per minute, used only by the two login routes
    ThrottlerModule.forRootAsync({
      useFactory: (configService: ConfigService) => ({
        throttlers: [
          {
            ttl: LOGIN_WINDOW_MS,
            limit: loginThrottleLimit({ LOGIN_THROTTLE_LIMIT: configService.get<string>("LOGIN_THROTTLE_LIMIT") }),
          },
        ],
        errorMessage: TOO_MANY_LOGINS,
      }),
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
