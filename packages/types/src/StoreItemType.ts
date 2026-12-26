/**
 * StoreItemType
 *
 * Defines the types of items available in the reward store.
 */
export enum StoreItemType {
  /** No longer sold (rest days are declared by the teacher); kept only so old purchases still read */
  STREAK_SHIELD = 'STREAK_SHIELD',
  AVATAR_FRAME = 'AVATAR_FRAME',
  TITLE = 'TITLE',
  DOUBLE_XP = 'DOUBLE_XP',
  REAL_WORLD = 'REAL_WORLD', // Admin-configured physical prizes
}

/** The kinds of item a mosque can put in its store */
export const SELLABLE_STORE_ITEM_TYPES: readonly StoreItemType[] = Object.values(StoreItemType).filter(
  (type) => type !== StoreItemType.STREAK_SHIELD,
);

/**
 * Validates if a string is a valid StoreItemType
 */
export function isStoreItemType(value: any): value is StoreItemType {
  return Object.values(StoreItemType).includes(value);
}
