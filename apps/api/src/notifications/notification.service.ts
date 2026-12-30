import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as webPush from 'web-push';

import { PushSubscription } from './entities/push-subscription.entity';
import { databaseDetail, safely, stackWithCauses } from "../common/utils/error-log";

export interface NotificationPayload {
  title: string;
  body: string;
  icon?: string; // app icon URL
  badge?: string;
  tag?: string; // dedup tag
  data?: {
    url?: string; // URL to open on click
  };
}

@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);

  constructor(
    @InjectRepository(PushSubscription)
    private readonly pushSubRepo: Repository<PushSubscription>,
  ) {
    if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
      webPush.setVapidDetails(
        'mailto:admin@halaqat.app',
        process.env.VAPID_PUBLIC_KEY,
        process.env.VAPID_PRIVATE_KEY,
      );
    } else {
      this.logger.warn('VAPID keys not configured. Web push notifications will not work.');
    }
  }

  async subscribe(studentId: string, subscription: any) {
    const existing = await this.pushSubRepo.findOne({
      where: { studentId, endpoint: subscription.endpoint },
    });

    if (existing) {
      existing.isActive = true;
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
    });
    
    await this.pushSubRepo.save(created);
    return { success: true };
  }

  async unsubscribe(studentId: string, endpoint: string) {
    await this.pushSubRepo.delete({ studentId, endpoint });
    return { success: true };
  }

  async sendNotification(studentId: string, payload: NotificationPayload) {
    const subscriptions = await this.pushSubRepo.find({
      where: { studentId, isActive: true },
    });

    for (const sub of subscriptions) {
      try {
        await webPush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: { auth: sub.authKey, p256dh: sub.p256dhKey },
          },
          JSON.stringify(payload),
        );
      } catch (error: unknown) {
        const status = safely(() => (error as { statusCode?: unknown } | null)?.statusCode);
        if (status === 410 || status === 404) {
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
  }

  async sendBulkNotification(studentIds: string[], payload: NotificationPayload) {
    const uniqueIds = Array.from(new Set(studentIds));
    for (const studentId of uniqueIds) {
      await this.sendNotification(studentId, payload);
    }
  }
}
