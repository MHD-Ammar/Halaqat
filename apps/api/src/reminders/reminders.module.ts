import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { RemindersScheduler } from "./reminders.scheduler";
import { RemindersService } from "./reminders.service";
import { NotificationsModule } from "../notifications/notifications.module";
import { Student } from "../students/entities/student.entity";

/** Gentle reminders: one a day at the student's time, and "don't miss twice" (ADR 0004) */
@Module({
  imports: [TypeOrmModule.forFeature([Student]), NotificationsModule],
  providers: [RemindersService, RemindersScheduler],
  exports: [RemindersService],
})
export class RemindersModule {}
