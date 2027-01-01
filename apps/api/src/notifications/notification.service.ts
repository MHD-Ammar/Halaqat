import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import * as webPush from 'web-push';

import { PushSubscription } from './entities/push-subscription.entity';
import { inLanguage, type NotificationPayload } from './push-language';
import { databaseDetail, safely, stackWithCauses } from "../common/utils/error-log";
import { isInScript } from "../common/utils/in-script";

export type { NotificationPayload } from './push-language';

/** Push service answers that say the phone dropped the subscription: it is switched off (any other
 * answer may be the server's own mistake, such as a wrong key, so the subscription stays) */
const GONE_FOR_GOOD = new Set([404, 410]);

@Injectable()
export class NotificationService implements OnModuleInit {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @InjectRepository(PushSubscription)
    private readonly pushSubRepo: Repository<PushSubscription>,
  ) {
    const publicKey = process.env.VAPID_PUBLIC_KEY;
    const privateKey = process.env.VAPID_PRIVATE_KEY;
    if (publicKey && privateKey) {
      webPush.setVapidDetails('mailto:admin@halaqat.app', publicKey, privateKey);
    } else {
      this.logger.warn('VAPID keys not configured. Web push notifications will not work.');
    }
  }

  /**
   * Phones that subscribed with an earlier server key can never get a push (the push service
   * refuses it), so once the keys change they're switched off and the reminder no longer shows
   * as on for them; one saved before keys were kept counts as made with the key now. Only the
   * API does it (a script's own app, with whatever keys its shell has, changes nothing), and a
   * phone switched off stays off: the student turns the reminder on again.
   */
  async onModuleInit(): Promise<void> {
    const key = this.publicKey;
    if (!key || isInScript()) return;
    try {
      await this.pushSubRepo.query(`UPDATE push_subscription SET server_key = $1 WHERE server_key IS NULL`, [key]);
      await this.pushSubRepo.query(
        `UPDATE push_subscription SET is_active = false WHERE is_active AND server_key <> $1`,
        [key],
      );
    } catch (error) {
      // (the server still starts; the next start tries again)
      this.logger.error(`Switching off phones with an earlier push key failed${databaseDetail(error)}`, stackWithCauses(error));
    }
  }

  /** Whether this server can send pushes (its VAPID keys are set) */
  get enabled(): boolean {
    return !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
  }

  /** The public key a phone subscribes with, or null when pushes are off */
  get publicKey(): string | null {
    return this.enabled ? (process.env.VAPID_PUBLIC_KEY ?? null) : null;
  }

  async subscribe(
    studentId: string,
    subscription: { endpoint: string; keys: { auth: string; p256dh: string }; serverKey?: string; locale?: "ar" | "en" },
  ) {
    // (the key the browser subscribed with: the reminders service has checked it is the server's key now, when it has keys)
    // A phone gets one student's pushes, the student who turned them on there last (an endpoint
    // is one browser, whichever mosque; signing out drops the phone's subscription too)
    await this.pushSubRepo.delete({ endpoint: subscription.endpoint, studentId: Not(studentId) });
    const locale = subscription.locale ?? "ar";
    const existing = await this.pushSubRepo.findOne({
      where: { studentId, endpoint: subscription.endpoint },
    });

    if (existing) {
      existing.isActive = true;
      existing.serverKey = subscription.serverKey ?? null;
      existing.locale = locale;
      existing.authKey = subscription.keys.auth;
      existing.p256dhKey = subscription.keys.p256dh;
      await this.pushSubRepo.save(existing);
      return { success: true };
    }

    const created = this.pushSubRepo.create({
      studentId,
      endpoint: subscription.endpoint,
      authKey: subscription.keys.auth,
      p256dhKey: subscription.keys.p256dh,
      serverKey: subscription.serverKey ?? null,
      locale,
    });
    
    await this.pushSubRepo.save(created);
    return { success: true };
  }

  /** Drops every phone of the student: no push goes to them after this */
  async unsubscribeAll(studentId: string) {
    await this.pushSubRepo.delete({ studentId });
  }

  /** `removed` says whether the phone was this student's (one that gets another student's pushes stays) */
  async unsubscribe(studentId: string, endpoint: string) {
    const { affected } = await this.pushSubRepo.delete({ studentId, endpoint });
    return { success: true, removed: !!affected };
  }

  /** Sends to every phone of the student; how many took it */
  async sendNotification(studentId: string, payload: NotificationPayload): Promise<number> {
    const subscriptions = await this.pushSubRepo.find({
      where: { studentId, isActive: true },
    });

    let delivered = 0;
    for (const sub of subscriptions) {
      try {
        await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { auth: sub.authKey, p256dh: sub.p256dhKey },
          },
          JSON.stringify(inLanguage(payload, sub.locale)),
          // (a push service that doesn't answer doesn't hold up the pushes after it)
          { timeout: 10_000 },
        );
        delivered += 1;
      } catch (error: unknown) {
        const status = safely(() => (error as { statusCode?: unknown } | null)?.statusCode);
        if (typeof status === "number" && GONE_FOR_GOOD.has(status)) {
          // The phone dropped this subscription: stop using it (a failure here
          // doesn't stop the pushes to the student's other phones)
          sub.isActive = false;
          await this.pushSubRepo.save(sub).catch((saveError: unknown) => {
            this.logger.error(`Failed to switch off a dropped push subscription${databaseDetail(saveError)}`, stackWithCauses(saveError));
          });
        } else {
          // The push service's answer (403 for a key mismatch, 413, 429) says why
          const code = typeof status === "number" ? ` (status ${status})` : "";
          this.logger.error(`Failed to send web push${code}`, stackWithCauses(error));
        }
      }
    }
    return delivered;
  }

  async sendBulkNotification(studentIds: string[], payload: NotificationPayload) {
    const uniqueIds = Array.from(new Set(studentIds));
    for (const studentId of uniqueIds) {
      await this.sendNotification(studentId, payload);
    }
  }
}
