import { Injectable, Logger } from "@nestjs/common";
import { Cron } from "@nestjs/schedule";

import { LeagueService } from "./league.service";
import { databaseDetail, stackWithCauses } from "../common/utils/error-log";
import { isInScript } from "../common/utils/in-script";

@Injectable()
export class LeagueScheduler {
  private readonly logger = new Logger(LeagueScheduler.name);
  private skipLogged = false;

  constructor(private readonly leagueService: LeagueService) {}

  /** Every hour, since each mosque's week ends at midnight in its own time zone */
  @Cron("5 * * * *", { timeZone: "UTC" })
  async handleWeeklyLeagueReset(): Promise<void> {
    // A command-line script's own copy of the app doesn't settle leagues (an
    // API running beside it still does)
    if (isInScript()) {
      if (!this.skipLogged) this.logger.log("League settlement skipped: running inside a script");
      this.skipLogged = true;
      return;
    }
    try {
      const result = await this.leagueService.processWeeklyReset();
      if (result.settledWeeks > 0) {
        this.logger.log(`League weeks settled: ${result.settledWeeks}, rows: ${result.processed}`);
      }
    } catch (error) {
      this.logger.error(`League settlement failed${databaseDetail(error)}`, stackWithCauses(error));
    }
  }
}
