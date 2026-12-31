import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";
import { TypeOrmModule } from "@nestjs/typeorm";

import { SaveKey } from "./save-key.entity";
import { SaveKeysService } from "./save-keys.service";
import { SaveOnceInterceptor } from "./save-once.interceptor";

/** Save keys: a save sent twice with the same key is made once (see SaveOnceInterceptor) */
@Module({
  imports: [TypeOrmModule.forFeature([SaveKey])],
  providers: [SaveKeysService, { provide: APP_INTERCEPTOR, useClass: SaveOnceInterceptor }],
})
export class SaveOnceModule {}
