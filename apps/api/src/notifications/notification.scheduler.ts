import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';

import { PushSubscription } from './entities/push-subscription.entity';
import { NotificationService } from './notification.service';
import { STREAK_BONUS_PAUSED } from '../common/constants/streak-multiplier';
import { mosqueToday, standingStreakNow } from '../daily-challenge/daily-streak';
import { Campaign } from '../daily-challenge/entities/campaign.entity';
import { DailySubmission } from '../daily-challenge/entities/daily-submission.entity';
import { Student } from '../students/entities/student.entity';

@Injectable()
export class NotificationScheduler {
  private readonly logger = new Logger(NotificationScheduler.name);

  constructor(
    private readonly notificationService: NotificationService,
    @InjectRepository(PushSubscription)
    private readonly pushSubRepo: Repository<PushSubscription>,
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
  ) {}

  /**
   * Students with notifications on who haven't recorded their mosque's today
   * in its running campaign yet (each mosque's day follows its own time zone).
   * A mosque with no running campaign has nothing to remind about.
   */
  private async subscribedWithoutToday(): Promise<{ student: Student; today: string }[]> {
    const activeSubs = await this.pushSubRepo.createQueryBuilder('sub')
      .where('sub.is_active = true')
      .select('sub.student_id', 'studentId')
      .distinct(true)
      .getRawMany<{ studentId: string }>();
    if (activeSubs.length === 0) return [];

    const manager = this.studentRepo.manager;
    const students = await this.studentRepo.find({
      where: { id: In(activeSubs.map((s) => s.studentId)) },
      select: ['id', 'mosqueId', 'streakShields'],
    });
    const dayByMosque = new Map<string, { today: string; campaignId: string | null }>();
    const pending: { student: Student; today: string }[] = [];
    for (const student of students) {
      let day = dayByMosque.get(student.mosqueId);
      if (!day) {
        const campaign = await manager.findOne(Campaign, {
          where: { mosqueId: student.mosqueId, isActive: true },
          select: ['id'],
        });
        day = { today: await mosqueToday(manager, student.mosqueId), campaignId: campaign?.id ?? null };
        dayByMosque.set(student.mosqueId, day);
      }
      if (!day.campaignId) continue;
      const done = await manager.exists(DailySubmission, {
        where: { studentId: student.id, campaignId: day.campaignId, submissionDate: day.today },
      });
      if (!done) pending.push({ student, today: day.today });
    }
    return pending;
  }

  // Skipped while the streak is paused (STREAK_BONUS_PAUSED): nothing in the app
  // records a day, so the reminder would repeat every day. It comes back with
  // the streak (docs/adr/0001-simplify-gamification.md).
  @Cron('0 18 * * *', { timeZone: 'Asia/Riyadh' })
  async sendStreakRiskReminders() {
    if (STREAK_BONUS_PAUSED) return;
    this.logger.log('Running streak risk reminders...');

    // Only students whose streak still stands (shields included) can lose it
    const idsToNotify: string[] = [];
    for (const { student, today } of await this.subscribedWithoutToday()) {
      if ((await standingStreakNow(this.studentRepo.manager, student, today)) > 0) {
        idsToNotify.push(student.id);
      }
    }
    if (idsToNotify.length === 0) return;

    await this.notificationService.sendBulkNotification(idsToNotify, {
      title: 'تنبيه السلسلة! 🔥',
      body: 'سلسلتك في خطر! باقي بضع ساعات لإتمام ورد اليوم والحفاظ على سلسلتك.',
      data: { url: '/student-portal' },
    });

    this.logger.log(`Sent streak reminders to ${idsToNotify.length} students.`);
  }

  // Skipped while the streak is paused (see above).
  @Cron('0 16 * * *', { timeZone: 'Asia/Riyadh' })
  async sendDailyQuestReminder() {
    if (STREAK_BONUS_PAUSED) return;
    this.logger.log('Running daily quest reminders...');

    const idsToNotify = (await this.subscribedWithoutToday()).map(({ student }) => student.id);
    if (idsToNotify.length === 0) return;

    await this.notificationService.sendBulkNotification(idsToNotify, {
      title: 'ورد اليوم 📖',
      body: 'لم تكمل ورد اليوم بعد! هل أنت مستعد لإنجازه الآن؟',
      data: { url: '/student-portal' },
    });

    this.logger.log(`Sent daily reminders to ${idsToNotify.length} students.`);
  }

  // League result notification is tricky without directly coupling to League reset.
  // The service can expose a method to notify results, and we'll let LeagueService call it, or run a cron after LeagueService reset.
  @Cron('30 0 * * 0', { timeZone: 'UTC' })
  async sendLeagueResultsReminder() {
    // This is a placeholder since actual league results should be sent when league reset happens,
    // or we query newly created last week results.
    this.logger.log('League reset reminder would run here.');
  }
}
