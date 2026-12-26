import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { MemorizationPlan } from "./entities/memorization-plan.entity";
import { PlansController } from "./plans.controller";
import { PlansService } from "./plans.service";
import { Circle } from "../circles/entities/circle.entity";
import { MemoryModule } from "../memory/memory.module";
import { Recitation } from "../progress/entities/recitation.entity";
import { Student } from "../students/entities/student.entity";

@Module({
  imports: [TypeOrmModule.forFeature([MemorizationPlan, Recitation, Circle, Student]), MemoryModule],
  controllers: [PlansController],
  providers: [PlansService],
  exports: [PlansService],
})
export class PlansModule {}
