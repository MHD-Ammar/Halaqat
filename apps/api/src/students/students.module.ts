/**
 * Students Module
 *
 * Module for managing students in study circles.
 */

import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { Student } from "./entities/student.entity";
import { StudentsController } from "./students.controller";
import { StudentsService } from "./students.service";
import { CirclesModule } from "../circles/circles.module";
import { ParentAccessModule } from "../parent-access/parent-access.module";

@Module({
  imports: [
    TypeOrmModule.forFeature([Student]),
    CirclesModule, // For ownership validation
    ParentAccessModule, // Parents' links and codes for imported students
  ],
  controllers: [StudentsController],
  providers: [StudentsService],
  exports: [StudentsService],
})
export class StudentsModule {}
