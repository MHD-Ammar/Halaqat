import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { CommitmentService } from "./commitment.service";
import { CircleRestDay } from "./entities/circle-rest-day.entity";
import { HomeReview } from "./entities/home-review.entity";
import { HomeReviewService } from "./home-review.service";
import { RestDaysController } from "./rest-days.controller";
import { RestDaysService } from "./rest-days.service";
import { Circle } from "../circles/entities/circle.entity";
import { Student } from "../students/entities/student.entity";

/** The weekly commitment, comebacks, the circle's rest days (ADR 0002) and review at home */
@Module({
  imports: [
    TypeOrmModule.forFeature([CircleRestDay, HomeReview, Circle, Student]),
  ],
  controllers: [RestDaysController],
  providers: [RestDaysService, CommitmentService, HomeReviewService],
  exports: [CommitmentService, HomeReviewService],
})
export class CommitmentModule {}
