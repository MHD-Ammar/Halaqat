/**
 * Applies starter defaults at app start: the shared platform defaults, then
 * every mosque that has not had its own defaults yet (for example one added
 * straight to the database).
 */

import { Injectable, Logger, OnApplicationBootstrap } from "@nestjs/common";
import { DataSource, IsNull } from "typeorm";

import { Mosque } from "./entities/mosque.entity";
import { applyMosqueDefaults, ensurePlatformDefaults } from "./mosque-defaults";
import { databaseDetail, stackWithCauses } from "../common/utils/error-log";

@Injectable()
export class MosqueDefaultsService implements OnApplicationBootstrap {
  private readonly logger = new Logger(MosqueDefaultsService.name);

  constructor(private readonly dataSource: DataSource) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      await this.dataSource.transaction((manager) => ensurePlatformDefaults(manager));
    } catch (error) {
      this.logger.error(`Failed to add the platform defaults${databaseDetail(error)}`, stackWithCauses(error));
    }

    let pending: Pick<Mosque, "id" | "name">[];
    try {
      pending = await this.dataSource.manager.find(Mosque, {
        where: { defaultsAppliedAt: IsNull() },
        select: ["id", "name"],
      });
    } catch (error) {
      this.logger.error(`Failed to list mosques waiting for starter defaults${databaseDetail(error)}`, stackWithCauses(error));
      return;
    }
    // One transaction per mosque, so one failing mosque does not hold back the others.
    for (const mosque of pending) {
      try {
        const applied = await this.dataSource.transaction((manager) =>
          applyMosqueDefaults(manager, mosque.id),
        );
        if (applied) this.logger.log(`Applied starter defaults to mosque ${mosque.name}`);
      } catch (error) {
        this.logger.error(`Failed to apply starter defaults to mosque ${mosque.id}${databaseDetail(error)}`, stackWithCauses(error));
      }
    }
  }
}
