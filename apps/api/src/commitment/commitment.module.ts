import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { CommitmentService } from "./commitment.service";
import { CircleRestDay } from "./entities/circle-rest-day.entity";
import { RestDaysController } from "./rest-days.controller";
import { RestDaysService } from "./rest-days.service";
import { Circle } from "../circles/entities/circle.entity";
import { Student } from "../students/entities/student.entity";

/** The weekly commitment, comebacks and the circle's rest days (ADR 0002) */
@Module({
  imports: [TypeOrmModule.forFeature([CircleRestDay, Circle, Student])],
  controllers: [RestDaysController],
  providers: [RestDaysService, CommitmentService],
  exports: [CommitmentService],
})
export class CommitmentModule {}
