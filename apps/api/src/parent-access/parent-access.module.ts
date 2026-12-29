import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { ParentAccess } from "./entities/parent-access.entity";
import { ParentAccessController } from "./parent-access.controller";
import { ParentAccessService } from "./parent-access.service";
import { CommitmentModule } from "../commitment/commitment.module";
import { MemoryModule } from "../memory/memory.module";
import { PlansModule } from "../plans/plans.module";

@Module({
  imports: [TypeOrmModule.forFeature([ParentAccess]), PlansModule, CommitmentModule, MemoryModule],
  controllers: [ParentAccessController],
  providers: [ParentAccessService],
  exports: [ParentAccessService],
})
export class ParentAccessModule {}
