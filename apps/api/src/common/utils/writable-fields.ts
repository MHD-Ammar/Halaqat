/**
 * Fields a client must never set through a create/update body: the primary key,
 * the managed timestamps, and the tenant. The server sets these itself.
 *
 * Without this, `repo.create({ ...body })` + `save()` with a foreign `id` turns
 * into an UPDATE of another row (possibly another mosque's), and
 * `Object.assign(entity, body)` can move a row to another tenant or soft-delete it.
 */
const PROTECTED_FIELDS = [
  "id",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "mosque",
  "mosqueId",
] as const;

/**
 * Returns a shallow copy of `data` without the protected fields, plus any
 * `extra` keys the caller also wants to keep server-controlled (e.g. a
 * teacher may not move a quest to another circle). A field left undefined is
 * left out too (a DTO's optional fields are on it as undefined), so
 * `Object.assign` changes only what the body sent; null still clears a field.
 */
export function writableFields<T extends object>(
  data: T,
  extra: readonly string[] = [],
): Partial<T> {
  const blocked = new Set<string>([...PROTECTED_FIELDS, ...extra]);
  return Object.fromEntries(
    Object.entries(data ?? {}).filter(([key, value]) => !blocked.has(key) && value !== undefined),
  ) as Partial<T>;
}
