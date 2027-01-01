import { REMINDER_MESSAGES, type ReminderSettings } from "@halaqat/types";
import { BadRequestException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { PushSubscriptionDto } from "./dto/reminder.dto";
import { reminderFor, REMINDER_TEXT, stillOnTime, type ReminderKind } from "./reminder-rules";
import { ATTENDED_SQL } from "../commitment/commitment-rules";
import { databaseDetail, stackWithCauses } from "../common/utils/error-log";
import { dayInTimeZone, mosqueTimeZone, timeInTimeZone } from "../common/utils/mosque-day";
import { NotificationService } from "../notifications/notification.service";
import { recordedRowSql } from "../sessions/session-recorded";
import { Student } from "../students/entities/student.entity";

/** A reminder due to one student */
export interface DueReminder {
  studentId: string;
  mosqueId: string;
  kind: ReminderKind;
  /** The mosque's date it is due on */
  today: string;
  /** The last day a reminder went before this one, put back when no phone takes it */
  remindedBefore: string | null;
  /** The student's picked time */
  reminderTime: string;
}

interface Candidate {
  id: string;
  reminder_time: string | null;
  reminded_on: string | null;
  set_at: string | null;
  done_today: boolean;
  rest_today: boolean;
  last_absence: string | null;
}

/**
 * Gentle reminders (ADR 0004): the student picks a time; every quarter hour
 * the students whose reminder is due get one push, at most one a day.
 */
@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);
  private offLogged = false;

  constructor(
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
    private readonly notifications: NotificationService,
  ) {}

  /**
   * The reminder as the student sees it: on only while a phone of theirs can get it; `here` says
   * whether the asking device (by its push endpoint) is one of them
   */
  async settings(studentId: string, mosqueId: string, endpoint?: string): Promise<ReminderSettings> {
    const [row]: Array<{ reminder_time: string | null; phones: boolean; here: boolean }> = await this.studentRepo.query(
      `SELECT st.reminder_time,
              EXISTS (SELECT 1 FROM push_subscription ps WHERE ps.student_id = st.id AND ps.is_active) AS phones,
              EXISTS (SELECT 1 FROM push_subscription ps WHERE ps.student_id = st.id AND ps.is_active AND ps.endpoint = $3) AS here
         FROM student st WHERE st.id = $1 AND st.mosque_id = $2 AND st.deleted_at IS NULL`,
      [studentId, mosqueId, endpoint ?? null],
    );
    if (!row) throw new NotFoundException("Student not found");
    return { time: row.phones ? row.reminder_time : null, pushKey: this.notifications.publicKey, here: row.here };
  }

  /**
   * Takes a phone's push subscription; when the student had none on, the reminder counts as turned
   * on now (a time already passed today waits for tomorrow)
   */
  async turnOnPhone(studentId: string, mosqueId: string, subscription: PushSubscriptionDto) {
    // (a page opened before the server's keys changed subscribes with the earlier key, which gets nothing)
    const key = this.notifications.publicKey;
    if (key && subscription.serverKey !== key) throw new BadRequestException(REMINDER_MESSAGES.oldKey);
    const [row]: Array<{ phones: boolean }> = await this.studentRepo.query(
      `SELECT EXISTS (SELECT 1 FROM push_subscription ps WHERE ps.student_id = st.id AND ps.is_active) AS phones
         FROM student st WHERE st.id = $1 AND st.mosque_id = $2 AND st.deleted_at IS NULL`,
      [studentId, mosqueId],
    );
    if (!row) throw new NotFoundException("Student not found");
    const result = await this.notifications.subscribe(studentId, subscription);
    if (!row.phones) await this.studentRepo.update({ id: studentId, mosqueId }, { reminderSetAt: new Date() });
    return result;
  }

  /** Sets the time, or with null turns reminders off: no push goes to the student's phones after that */
  async setTime(studentId: string, mosqueId: string, time: string | null, endpoint?: string): Promise<ReminderSettings> {
    // When it was turned on or changed is kept: a time saved after it passed waits for tomorrow
    // (saving the same time while it's on changes nothing). An UPDATE answers [rows, count]
    const [, found] = (await this.studentRepo.query(
      `UPDATE student SET reminder_set_at = CASE
                WHEN reminder_time IS DISTINCT FROM $3
                  OR NOT EXISTS (SELECT 1 FROM push_subscription ps WHERE ps.student_id = student.id AND ps.is_active)
                THEN now() AT TIME ZONE 'UTC' ELSE reminder_set_at END,
              reminder_time = $3
        WHERE id = $1 AND mosque_id = $2 AND deleted_at IS NULL`,
      [studentId, mosqueId, time],
    )) as [unknown[], number];
    if (!found) throw new NotFoundException("Student not found");
    if (time === null) await this.notifications.unsubscribeAll(studentId);
    return this.settings(studentId, mosqueId, endpoint);
  }

  /** Sends the reminders due now in every mosque; how many went */
  async sendDue(now: Date = new Date()): Promise<number> {
    if (!this.notifications.enabled) {
      if (!this.offLogged) this.logger.warn("Reminders are off: this server has no push keys");
      this.offLogged = true;
      return 0;
    }
    // (the clock as the run goes on: slow push services can make it long)
    const runStartedAt = Date.now();
    const clockNow = () => new Date(now.getTime() + Date.now() - runStartedAt);
    let sent = 0;
    for (const mosqueId of await this.mosquesWithPush()) {
      try {
        sent += await this.sendDueIn(mosqueId, clockNow);
      } catch (error) {
        // One mosque's failure doesn't keep the others' reminders back
        this.logger.error(`Reminders failed for a mosque${databaseDetail(error)}`, stackWithCauses(error));
      }
    }
    return sent;
  }

  /** Mosques with a student who turned notifications on */
  private async mosquesWithPush(): Promise<string[]> {
    const rows: Array<{ mosque_id: string }> = await this.studentRepo.query(
      `SELECT DISTINCT st.mosque_id FROM student st JOIN push_subscription ps ON ps.student_id = st.id AND ps.is_active
        WHERE st.deleted_at IS NULL`,
    );
    return rows.map((row) => row.mosque_id);
  }

  /** The reminders due at a moment in every mosque, sending nothing (for a dry run) */
  async dueAt(now: Date): Promise<DueReminder[]> {
    const due: DueReminder[] = [];
    for (const mosqueId of await this.mosquesWithPush()) due.push(...(await this.dueIn(mosqueId, now)));
    return due;
  }

  private async sendDueIn(mosqueId: string, clockNow: () => Date): Promise<number> {
    const timeZone = await mosqueTimeZone(this.studentRepo.manager, mosqueId);
    let sent = 0;
    for (const due of await this.dueIn(mosqueId, clockNow())) {
      // (slow push services can make a run long: a reminder no longer on time waits for tomorrow)
      if (!stillOnTime(due.reminderTime, timeInTimeZone(timeZone, clockNow()))) continue;
      try {
        if (await this.sendOne(due)) sent += 1;
      } catch (error) {
        // (one student's failure doesn't keep the rest of the mosque's reminders back)
        this.logger.error(`A reminder failed${databaseDetail(error)}`, stackWithCauses(error));
      }
    }
    return sent;
  }

  /** Claims today for the student and sends; gives today back when no phone took it */
  private async sendOne({ studentId, kind, today, remindedBefore }: DueReminder): Promise<boolean> {
    // Claimed first, so two runs at once send it once (an UPDATE answers [rows, count])
    const [, claimed] = (await this.studentRepo.query(
      `UPDATE student SET reminded_on = $2 WHERE id = $1 AND reminded_on IS DISTINCT FROM $2`,
      [studentId, today],
    )) as [unknown[], number];
    if (claimed === 0) return false;
    let delivered = 0;
    try {
      delivered = await this.notifications.sendNotification(studentId, {
        ...REMINDER_TEXT[kind],
        tag: "halaqat-reminder",
        // (the phone's language goes in front: push-language.ts)
        data: { url: "/student-portal" },
      });
    } finally {
      if (delivered === 0) {
        // (no phone took it: today isn't counted, so a later run can still send it, come-back words included)
        await this.studentRepo.query(`UPDATE student SET reminded_on = $3 WHERE id = $1 AND reminded_on = $2`, [studentId, today, remindedBefore]);
      }
    }
    return delivered > 0;
  }

  /** The students of a mosque whose reminder is due at a moment, with which one */
  private async dueIn(mosqueId: string, now: Date): Promise<DueReminder[]> {
    const timeZone = await mosqueTimeZone(this.studentRepo.manager, mosqueId);
    const today = dayInTimeZone(timeZone, now);
    const clock = timeInTimeZone(timeZone, now);
    // A recitation in a session shows the student came, whatever the register says; a register the
    // teacher hasn't saved yet (everyone starts present) says nothing; rest days and excused are no absence
    const recited = `EXISTS (SELECT 1 FROM recitation rc WHERE rc.session_id = s.id AND rc.student_id = st.id AND rc.deleted_at IS NULL)`;
    const candidates: Candidate[] = await this.studentRepo.query(
      `SELECT st.id, st.reminder_time, to_char(st.reminded_on, 'YYYY-MM-DD') AS reminded_on,
              to_char(st.reminder_set_at AT TIME ZONE 'UTC' AT TIME ZONE $3, 'YYYY-MM-DD HH24:MI') AS set_at,
              (EXISTS (SELECT 1 FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
                        WHERE a.student_id = st.id AND a.deleted_at IS NULL AND s.date = $2
                          AND ((a.status IN (${ATTENDED_SQL}) AND ${recordedRowSql("a")}) OR ${recited}))
               OR EXISTS (SELECT 1 FROM home_review h WHERE h.student_id = st.id AND h.day = $2 AND h.deleted_at IS NULL)) AS done_today,
              EXISTS (SELECT 1 FROM circle_rest_day r WHERE r.circle_id = st.circle_id AND r.deleted_at IS NULL
                        AND $2 BETWEEN r.start_date AND r.end_date) AS rest_today,
              (SELECT CASE WHEN last.absent THEN to_char(last.date, 'YYYY-MM-DD') END FROM (
                 SELECT s.date, (a.status = 'ABSENT' AND NOT ${recited}) AS absent
                   FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
                  WHERE a.student_id = st.id AND a.deleted_at IS NULL AND s.date < $2
                    AND (${recordedRowSql("a")} OR ${recited}) AND (a.status <> 'EXCUSED' OR ${recited})
                    AND NOT EXISTS (SELECT 1 FROM circle_rest_day rd WHERE rd.circle_id = s.circle_id AND rd.deleted_at IS NULL
                                      AND s.date BETWEEN rd.start_date AND rd.end_date)
                  ORDER BY s.date DESC, s.created_at DESC LIMIT 1) last) AS last_absence
         FROM student st
        WHERE st.mosque_id = $1 AND st.deleted_at IS NULL
          AND st.reminder_time IS NOT NULL
          AND EXISTS (SELECT 1 FROM push_subscription ps WHERE ps.student_id = st.id AND ps.is_active)
          AND st.reminded_on IS DISTINCT FROM $2`,
      [mosqueId, today, timeZone],
    );
    return candidates.flatMap((c) => {
      const kind = reminderFor({
        now: clock,
        today,
        reminderTime: c.reminder_time,
        remindedOn: c.reminded_on,
        setAt: c.set_at,
        doneToday: c.done_today,
        restToday: c.rest_today,
        lastAbsence: c.last_absence,
      });
      return kind && c.reminder_time ? [{ studentId: c.id, mosqueId, kind, today, remindedBefore: c.reminded_on, reminderTime: c.reminder_time }] : [];
    });
  }
}