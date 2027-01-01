import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { Season } from "./entities/season.entity";
import { SeasonsController } from "./seasons.controller";
import { SeasonsService } from "./seasons.service";
import { Student } from "../students/entities/student.entity";

/** Seasons of 8 weeks with a fresh league start and an archive (ADR 0003) */
@Module({
  imports: [TypeOrmModule.forFeature([Season, Student])],
  controllers: [SeasonsController],
  providers: [SeasonsService],
  exports: [SeasonsService],
})
export class SeasonsModule {}
