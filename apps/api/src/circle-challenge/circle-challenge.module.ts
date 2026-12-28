import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { CircleChallengeController } from "./circle-challenge.controller";
import { CircleChallengeService } from "./circle-challenge.service";
import { CircleChallenge } from "./entities/circle-challenge.entity";
import { Circle } from "../circles/entities/circle.entity";
import { Student } from "../students/entities/student.entity";

/** A goal the whole circle works toward together (reference study, part 5) */
@Module({
  imports: [TypeOrmModule.forFeature([CircleChallenge, Circle, Student])],
  controllers: [CircleChallengeController],
  providers: [CircleChallengeService],
  exports: [CircleChallengeService],
})
export class CircleChallengeModule {}
