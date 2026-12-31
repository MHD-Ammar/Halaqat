import { randomUUID } from "crypto";

import { SAVE_KEY_KEPT_MS, SAVE_KEY_MESSAGES } from "@halaqat/types";
import { ConflictException, Injectable, Logger, UnprocessableEntityException } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";
import { InjectRepository } from "@nestjs/typeorm";
import { IsNull, LessThan, Repository } from "typeorm";

import { SaveKey } from "./save-key.entity";
import { SAVE_ON_ITS_WAY_MS } from "./save-once-rules";
import { databaseDetail, stackWithCauses } from "../utils/error-log";
import { isInScript } from "../utils/in-script";
import { isUniqueViolation } from "../utils/unique-violation";

/** Where a save with a key stands: new (claimed now, to be made), or made before (its answer is given again) */
export type SaveStart = { kind: "new"; claimId: string } | { kind: "madeBefore"; response: unknown };

@Injectable()
export class SaveKeysService {
  private readonly logger = new Logger(SaveKeysService.name);

  constructor(@InjectRepository(SaveKey) private readonly keys: Repository<SaveKey>) {}

  /**
   * Starts a save with a key: claims the key for it, or gives the answer of
   * the same save made before. The same key for another save is refused. An
   * unanswered claim is never made again: a recent one is still on its way, an
   * older one ended without an answer (it may or may not have been made).
   */
  async start(ownerId: string, key: string, fingerprint: string, again = false): Promise<SaveStart> {
    // (the claim's id is made here, so a claim whose insert may have gone through unheard is removed by it alone)
    const claimId = randomUUID();
    try {
      await this.keys.insert({ id: claimId, ownerId, key, fingerprint, answeredAt: null, endedUnansweredAt: null, response: null });
      return { kind: "new", claimId };
    } catch (error) {
      if (!isUniqueViolation(error, "save_key")) {
        // (this claim may have been made before the connection failed: it goes, so the same save sent
        // again isn't held up by a claim whose save never ran; an insert still on its way after this
        // can still leave one, which a resend then hears as on its way, and later as unsettled)
        await this.keys.delete({ id: claimId, answeredAt: IsNull() }).catch((cleanup: unknown) => {
          this.logger.error(`Removing a save's unheard claim failed${databaseDetail(cleanup)}`, stackWithCauses(cleanup));
        });
        throw error;
      }
    }
    const earlier = await this.keys
      .createQueryBuilder("k")
      .select(["k.fingerprint AS fingerprint", "k.answered_at AS answered_at", "k.ended_unanswered_at AS ended_unanswered_at", "k.response AS response"])
      // (the age on the database's own clock, which set the time it was claimed)
      .addSelect("k.created_at > now() - make_interval(secs => :onItsWay)", "on_its_way")
      .where("k.owner_id = :ownerId AND k.key = :key", { ownerId, key, onItsWay: SAVE_ON_ITS_WAY_MS / 1000 })
      .getRawOne<{ fingerprint: string; answered_at: Date | null; ended_unanswered_at: Date | null; response: unknown; on_its_way: boolean }>();
    // (gone just now: a refused save let its key go; this save is sent again)
    if (!earlier && !again) return this.start(ownerId, key, fingerprint, true);
    if (!earlier) throw new ConflictException(SAVE_KEY_MESSAGES.inProgress);
    if (earlier.fingerprint !== fingerprint) throw new UnprocessableEntityException(SAVE_KEY_MESSAGES.reused);
    if (earlier.answered_at !== null) return { kind: "madeBefore", response: earlier.response ?? undefined };
    // (still on its way, unless it ended already or was claimed too long ago, the server having stopped)
    throw new ConflictException(earlier.on_its_way && earlier.ended_unanswered_at === null ? SAVE_KEY_MESSAGES.inProgress : SAVE_KEY_MESSAGES.unsettled);
  }

  /** Keeps a made save's answer for the same save sent again */
  async finish(claimId: string, response: unknown): Promise<void> {
    // (as the answer goes out: plain JSON, nothing for no body)
    const body = response === undefined || response === null ? null : (JSON.parse(JSON.stringify(response)) as object);
    this.heldBy(await this.keys.update({ id: claimId, answeredAt: IsNull() }, { answeredAt: new Date(), response: body }), "keep its answer");
  }

  /** A claim gone while its save ran (it shouldn't be) is logged: that save's key no longer holds it */
  private heldBy(result: { affected?: number | null }, step: string) {
    if (result.affected === 0) this.logger.error(`A save's claim was gone when it came to ${step}`);
  }

  /** Marks a save that ended without an answer kept (it may have been made), so a resend hears so at once */
  async endUnanswered(claimId: string): Promise<void> {
    const result = await this.keys.update({ id: claimId, answeredAt: IsNull() }, { endedUnansweredAt: new Date() });
    // (none matched: answered after all, when keeping the answer failed only on its reply, or gone)
    if (result.affected === 0 && (await this.keys.existsBy({ id: claimId }))) return;
    this.heldBy(result, "end unanswered");
  }

  /** Lets a save the server refused (nothing of it was made) be sent again with its key */
  async release(claimId: string): Promise<void> {
    await this.keys.delete({ id: claimId, answeredAt: IsNull() });
  }

  /** Every hour, keys older than a day go */
  @Cron("17 * * * *", { timeZone: "UTC" })
  async prune(): Promise<void> {
    if (isInScript()) return;
    try {
      await this.keys.delete({ createdAt: LessThan(new Date(Date.now() - SAVE_KEY_KEPT_MS)) });
    } catch (error) {
      this.logger.error(`Clearing old save keys failed${databaseDetail(error)}`, stackWithCauses(error));
    }
  }
}
