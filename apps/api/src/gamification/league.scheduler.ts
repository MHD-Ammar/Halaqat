import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";

import { LeagueService } from "./league.service";

@Injectable()
export class LeagueScheduler {
  private readonly logger = new Logger(LeagueScheduler.name);

  constructor(private readonly leagueService: LeagueService) {}

  /** Every hour, since each mosque's week ends at midnight in its own time zone */
  @Cron("5 * * * *", { timeZone: "UTC" })
  async handleWeeklyLeagueReset(): Promise<void> {
    try {
      const result = await this.leagueService.processWeeklyReset();
      if (result.settledWeeks > 0) {
        this.logger.log(`League weeks settled: ${result.settledWeeks}, rows: ${result.processed}`);
      }
    } catch (error) {
      this.logger.error(`League settlement failed: ${String(error)}`);
    }
  }
}
