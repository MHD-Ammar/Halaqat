/** A form field's value: text, a number, a yes/no, or nothing (forms here hold no lists or objects) */
export type FieldValue = string | number | boolean | null | undefined;

/** A field's value as a form compares it: text without the spaces around it, nothing as empty */
export const sameFieldValue = (a: FieldValue, b: FieldValue) => String(a ?? "").trim() === String(b ?? "").trim();
// (the forms' values are all field values; the generic rows below are typed loosely)
const same = (a: unknown, b: unknown) => sameFieldValue(a as FieldValue, b as FieldValue);

/** The fields a form holds differently from the row it opened with */
export function changedFields<V extends object>(values: V, opened: V): (keyof V)[] {
  return (Object.keys(values) as (keyof V)[]).filter((field) => !same(values[field], opened[field]));
}

/** Where an edit stands against the row as the server has it now */
export type EditStanding<V> =
  | { state: "ready"; changed: (keyof V)[] }
  /**
   * Someone changed the row meanwhile: show `merged` (the row now, this
   * admin's own changes kept, except where both changed the same field
   * differently: there it shows the other change, listed in `conflicts`)
   */
  | { state: "changedElsewhere"; changed: (keyof V)[]; conflicts: (keyof V)[]; merged: V }
  /** Someone deleted the row meanwhile */
  | { state: "deleted" };

/**
 * Compares an edit with the row as it was when the form opened and as the
 * server has it now (read again just before saving; undefined when it is
 * gone), so a save doesn't undo another admin's change that came before it.
 * `changed`: the fields this admin changed to something the row doesn't hold
 * now. Fields in one of `groups` (a reward's kind and value) go together:
 * when any of them is changed, all of them are, and a clash on one is a
 * clash on all.
 */
export function editStanding<V extends object>(
  values: V,
  opened: V,
  latest: V,
  groups?: ReadonlyArray<ReadonlyArray<keyof V>>,
): Exclude<EditStanding<V>, { state: "deleted" }>;
export function editStanding<V extends object>(
  values: V,
  opened: V,
  latest: V | undefined,
  groups?: ReadonlyArray<ReadonlyArray<keyof V>>,
): EditStanding<V>;
export function editStanding<V extends object>(
  values: V,
  opened: V,
  latest: V | undefined,
  groups: ReadonlyArray<ReadonlyArray<keyof V>> = [],
): EditStanding<V> {
  if (!latest) return { state: "deleted" };
  const fields = Object.keys(values) as (keyof V)[];
  const widen = (set: Set<keyof V>) => {
    for (const group of groups) {
      if (group.some((field) => set.has(field))) group.forEach((field) => set.add(field));
    }
    return set;
  };
  // A field set to what the row holds now needs nothing sent (both agree)
  const own = widen(new Set(fields.filter((field) => !same(values[field], opened[field]) && !same(values[field], latest[field]))));
  const elsewhere = widen(new Set(fields.filter((field) => !same(latest[field], opened[field]) && !same(latest[field], values[field]))));
  const changed = fields.filter((field) => own.has(field));
  if (elsewhere.size === 0) return { state: "ready", changed };
  const conflicts = changed.filter((field) => elsewhere.has(field));
  const merged = { ...latest };
  for (const field of changed) if (!elsewhere.has(field)) merged[field] = values[field];
  return { state: "changedElsewhere", changed, conflicts, merged };
}
