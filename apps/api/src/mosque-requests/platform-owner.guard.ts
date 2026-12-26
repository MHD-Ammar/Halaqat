import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from "@nestjs/common";

import { UsersService } from "../users/users.service";

/**
 * Lets only a platform owner through (the account's own flag, set from the
 * server). Runs after JwtAuthGuard; the flag is read from the account, not
 * the token.
 */
@Injectable()
export class PlatformOwnerGuard implements CanActivate {
  constructor(private readonly usersService: UsersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<{ user?: { id?: string; role?: string } }>();
    const user = req.user?.id ? await this.usersService.findById(req.user.id) : null;
    if (!user?.isPlatformOwner) {
      throw new ForbiddenException("Only the platform owner can do this");
    }
    return true;
  }
}
