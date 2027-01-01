import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";

import { RemindersService } from "./reminders.service";
import { databaseDetail, stackWithCauses } from "../common/utils/error-log";
import { isInScript } from "../common/utils/in-script";

@Injectable()
export class RemindersScheduler {
  private readonly logger = new Logger(RemindersScheduler.name);

  constructor(private readonly reminders: RemindersService) {}

  /** Every quarter hour, since each student picks a quarter hour in the mosque's own time zone */
  @Cron("*/15 * * * *", { timeZone: "UTC" })
  async handleReminders(): Promise<void> {
    // A command-line script's own copy of the app sends no reminders
    if (isInScript()) return;
    try {
      const sent = await this.reminders.sendDue();
      if (sent > 0) this.logger.log(`Reminders sent: ${sent}`);
    } catch (error) {
      this.logger.error(`Reminders failed${databaseDetail(error)}`, stackWithCauses(error));
    }
  }
}
