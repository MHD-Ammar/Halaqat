import { SAVE_ENDED_HEADER, SAVE_KEY_HEADER, SAVE_KEY_MESSAGES, SAVE_REPLAYED_HEADER } from "@halaqat/types";
import { BadRequestException, CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { Request, Response } from "express";
import { catchError, from, mergeMap, Observable, of, throwError } from "rxjs";

import { SaveKeysService } from "./save-keys.service";
import { isSaveKey, refusedBeforeMade, SAVE_METHODS, saveFingerprint } from "./save-once-rules";
import { SAVE_ONCE } from "./save-once.decorator";
import { databaseDetail, stackWithCauses } from "../utils/error-log";

/**
 * Makes a save sent with a save key once, on routes marked @SaveOnce(): the
 * first time it is made and its answer kept; sent again with the same key,
 * the kept answer is given back. Keys are kept under the signed-in account.
 */
@Injectable()
export class SaveOnceInterceptor implements NestInterceptor {
  private readonly logger = new Logger(SaveOnceInterceptor.name);

  constructor(
    private readonly saveKeys: SaveKeysService,
    private readonly reflector: Reflector,
  ) {}

  /** Logs a failed step on a save's claim (the save's own answer still goes out) */
  private logFailure(step: string) {
    return (error: unknown) => {
      this.logger.error(`${step} failed${databaseDetail(error)}`, stackWithCauses(error));
    };
  }

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (context.getType() !== "http" || !this.reflector.get<boolean>(SAVE_ONCE, context.getHandler())) return next.handle();
    const req = context.switchToHttp().getRequest<Request & { user?: { id?: string; mosqueId?: string | null } }>();
    const key = req.header(SAVE_KEY_HEADER);
    const ownerId = req.user?.id;
    if (key === undefined || !SAVE_METHODS.has(req.method) || !ownerId) return next.handle();
    if (!isSaveKey(key)) throw new BadRequestException(SAVE_KEY_MESSAGES.invalid);

    // (the account's mosque goes in the fingerprint: an account moved since never gets the old mosque's answer)
    const start = await this.saveKeys.start(ownerId, key, saveFingerprint(req.method, req.originalUrl, req.body, req.user?.mosqueId ?? null));
    // (the route's own status goes with it, as the first time; the header says the answer is the earlier one)
    if (start.kind === "madeBefore") {
      context.switchToHttp().getResponse<Response>().setHeader(SAVE_REPLAYED_HEADER, "true");
      return of(start.response);
    }
    return next.handle().pipe(
      mergeMap(async (response) => {
        // (the save was made: its answer goes out even if keeping it fails, and a resend then hears
        // the save ended without an answer, which is never made again)
        await this.saveKeys.finish(start.claimId, response).catch((error: unknown) => {
          this.logFailure("Keeping a save's answer")(error);
          return this.saveKeys.endUnanswered(start.claimId).catch(this.logFailure("Ending a save's claim"));
        });
        return response;
      }),
      // A refused save made nothing, so its key may be sent again; any other failure may have come
      // after the save was made, so its claim ends unanswered (the answer's header says so) and it is
      // never made again
      catchError((error: unknown) => {
        const refused = refusedBeforeMade(error);
        if (!refused) context.switchToHttp().getResponse<Response>().setHeader(SAVE_ENDED_HEADER, "true");
        const settle = refused ? this.saveKeys.release(start.claimId) : this.saveKeys.endUnanswered(start.claimId);
        return from(settle.catch(this.logFailure(refused ? "Letting a refused save's key go" : "Ending a save's claim"))).pipe(
          mergeMap(() => throwError(() => error)),
        );
      }),
    );
  }
}
