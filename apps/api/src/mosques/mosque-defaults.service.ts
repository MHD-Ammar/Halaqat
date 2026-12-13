/**
 * Applies starter defaults at app start: the shared platform defaults, then
 * every mosque that has not had its own defaults yet (for example one added
 * straight to the database).
 */

import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { DataSource, IsNull } from "typeorm";

import { Mosque } from "./entities/mosque.entity";
import { applyMosqueDefaults, ensurePlatformDefaults } from "./mosque-defaults";

@Injectable()
export class MosqueDefaultsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MosqueDefaultsService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.dataSource.transaction((manager) => ensurePlatformDefaults(manager));
      const pending = await this.dataSource.manager.find(Mosque, {
        where: { defaultsAppliedAt: IsNull() },
        select: ["id", "name"],
      });
      for (const mosque of pending) {
        const applied = await this.dataSource.transaction((manager) =>
          applyMosqueDefaults(manager, mosque.id),
        );
        if (applied) this.logger.log(`Applied starter defaults to mosque ${mosque.name}`);
      }
    } catch (error) {
      this.logger.error("Failed to apply starter defaults", error);
    }
  }
}
