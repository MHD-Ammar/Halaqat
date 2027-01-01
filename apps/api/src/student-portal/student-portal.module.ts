/**
 * Student Portal Module
 *
 * Feature module for the student-facing portal.
 * Includes gamification logic for quests, XP and leveling.
 */

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { LeaderboardController } from "./leaderboard.controller";
import { StudentPortalController } from "./student-portal.controller";
import { StudentPortalService } from "./student-portal.service";
import { StudentQuestsService } from "./student-quests.service";
import { CircleChallengeModule } from "../circle-challenge/circle-challenge.module";
import { CommitmentModule } from "../commitment/commitment.module";
import { Achievement } from "../gamification/entities/achievement.entity";
import { MilestoneReward } from "../gamification/entities/milestone-reward.entity";
import { StudentAchievement } from "../gamification/entities/student-achievement.entity";
import { StudentMilestone } from "../gamification/entities/student-milestone.entity";
import { GamificationModule } from "../gamification/gamification.module";
import { MemoryModule } from "../memory/memory.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PlansModule } from "../plans/plans.module";
import { Recitation } from "../progress/entities/recitation.entity";
import { QuestCompletion } from "../quests/entities/quest-completion.entity";
import { Quest } from "../quests/entities/quest.entity";
import { RemindersModule } from "../reminders/reminders.module";
import { SeasonsModule } from "../seasons/seasons.module";
import { Student } from "../students/entities/student.entity";

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Student,
      Recitation,
      Quest,
      QuestCompletion,
      MilestoneReward,
      StudentMilestone,
      Achievement,
      StudentAchievement,
    ]),
    GamificationModule,
    NotificationsModule,
    PlansModule,
    MemoryModule,
    CommitmentModule,
    CircleChallengeModule,
    SeasonsModule,
    RemindersModule,
  ],
  controllers: [StudentPortalController, LeaderboardController],
  providers: [StudentPortalService, StudentQuestsService],
  exports: [StudentPortalService],
})
export class StudentPortalModule {}
