/**
 * Current Mosque ID Decorator
 *
 * Extracts the authenticated user's mosque (tenant) id. Rejects the request
 * when the user has none, so a mosque-less account can never reach a
 * tenant-scoped query: TypeORM skips `undefined`/`null` where-values, which
 * would silently turn `{ id, mosqueId }` into a lookup by id alone.
 */

import { createParamDecorator, ExecutionContext, ForbiddenException } from "@nestjs/common";

export const CurrentMosqueId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const mosqueId: unknown = ctx.switchToHttp().getRequest().user?.mosqueId;
    if (typeof mosqueId !== "string" || mosqueId.length === 0) {
      throw new ForbiddenException("This account is not linked to a mosque");
    }
    return mosqueId;
  },
);
