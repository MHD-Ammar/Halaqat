import { NotFoundException } from "@nestjs/common";
import { FindOptionsRelations, FindOptionsWhere, ObjectLiteral, Repository } from "typeorm";

/**
 * Loads one row by id, but only if it belongs to the given mosque; otherwise 404.
 *
 * Use it for every lookup by id that comes from a request, so a user of one
 * mosque can never read or change another mosque's row. A row of another
 * mosque looks exactly like a missing one.
 */
export async function findInMosqueOrFail<T extends ObjectLiteral & { id: string; mosqueId: string }>(
  repo: Repository<T>,
  id: string,
  mosqueId: string,
  label: string,
  relations?: FindOptionsRelations<T>,
): Promise<T> {
  const row = await repo.findOne({
    where: { id, mosqueId } as FindOptionsWhere<T>,
    relations,
  });
  if (!row) {
    throw new NotFoundException(`${label} with ID ${id} not found`);
  }
  return row;
}

/** Throws 404 unless a row with this id exists in the given mosque. */
export async function assertInMosque<T extends ObjectLiteral & { id: string; mosqueId: string }>(
  repo: Repository<T>,
  id: string,
  mosqueId: string,
  label: string,
): Promise<void> {
  const exists = await repo.exists({ where: { id, mosqueId } as FindOptionsWhere<T> });
  if (!exists) {
    throw new NotFoundException(`${label} with ID ${id} not found`);
  }
}
