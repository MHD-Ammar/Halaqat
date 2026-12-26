import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { CampaignsController } from "./campaigns.controller";
import { DailyChallengeController } from "./daily-challenge.controller";
import { DailyChallengeService } from "./daily-challenge.service";
import { Campaign } from "./entities/campaign.entity";
import { DailySubmission } from "./entities/daily-submission.entity";
import { Circle } from "../circles/entities/circle.entity";
import { GamificationModule } from "../gamification/gamification.module";
import { Student } from "../students/entities/student.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([Campaign, DailySubmission, Student, Circle]),
    GamificationModule,
  ],
  controllers: [DailyChallengeController, CampaignsController],
  providers: [DailyChallengeService],
})
export class DailyChallengeModule {}
