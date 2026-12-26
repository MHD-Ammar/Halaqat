import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";

import { MosqueRequest } from "./entities/mosque-request.entity";
import { MosqueRequestsController } from "./mosque-requests.controller";
import { MosqueRequestsService } from "./mosque-requests.service";
import { PlatformOwnerGuard } from "./platform-owner.guard";
import { MosquesModule } from "../mosques/mosques.module";
import { UsersModule } from "../users/users.module";

@Module({
  imports: [TypeOrmModule.forFeature([MosqueRequest]), MosquesModule, UsersModule],
  controllers: [MosqueRequestsController],
  providers: [MosqueRequestsService, PlatformOwnerGuard],
})
export class MosqueRequestsModule {}
