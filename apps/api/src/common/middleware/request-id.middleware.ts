import { randomUUID } from "crypto";

import { Injectable, NestMiddleware } from "@nestjs/common";
import { NextFunction, Request, Response } from "express";

export const REQUEST_ID_HEADER = "x-request-id";

/** A forwarded id is kept only when it is short and plain, so it can't inject into logs. */
const SAFE_ID = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * Gives every request an id (the caller's x-request-id when it is safe, a
 * new UUID otherwise), sends it back in the response header, and makes it
 * available to the error filter, so a user can quote it and we can find the
 * matching log line.
 */
@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header(REQUEST_ID_HEADER);
    const requestId = incoming && SAFE_ID.test(incoming) ? incoming : randomUUID();
    (req as Request & { requestId?: string }).requestId = requestId;
    res.setHeader(REQUEST_ID_HEADER, requestId);
    next();
  }
}

export function requestIdOf(req: Request): string | undefined {
  return (req as Request & { requestId?: string }).requestId;
}
