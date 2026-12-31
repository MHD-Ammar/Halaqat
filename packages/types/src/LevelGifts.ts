/** The avatar frames the app can draw: a frame gift or store item names one of them */
export const AVATAR_FRAMES = ["gold", "emerald", "rainbow"] as const;

/** The most extra XP one level gift can give */
export const LEVEL_GIFT_MAX_XP = 100_000;

/** Whether a value names a frame the app can draw */
export function isAvatarFrame(value: string | null | undefined): boolean {
  return typeof value === "string" && (AVATAR_FRAMES as readonly string[]).includes(value.trim());
}

/**
 * The extra XP a level gift gives: a whole number from 1 to LEVEL_GIFT_MAX_XP,
 * in Western or Arabic digits. Anything else ("500xp", "-50", "1.5") is a gift
 * set up wrongly: null, so it is neither promised nor given.
 */
export function levelGiftXp(value: string | null | undefined): number | null {
  if (typeof value !== "string") return null;
  const digits = value
    .trim()
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  if (!/^[0-9]+$/.test(digits)) return null;
  const xp = Number(digits);
  return xp > 0 && xp <= LEVEL_GIFT_MAX_XP ? xp : null;
}

/** What keeps a level gift from saying what it holds, by its type */
export type LevelGiftProblem = "xp" | "frame" | "title" | "type";

/**
 * Why a level gift can't be shown and given as it is set up (null: it can).
 * The one rule for the claim, the admin's form and the student's card.
 */
export function levelGiftProblem(type: string | null | undefined, value: string | null | undefined): LevelGiftProblem | null {
  if (type === "BONUS_XP") return levelGiftXp(value) === null ? "xp" : null;
  if (type === "AVATAR_FRAME") return isAvatarFrame(value) ? null : "frame";
  if (type === "TITLE") return typeof value === "string" && value.trim() !== "" ? null : "title";
  return "type";
}

/**
 * Why a store item can't give what it sells as set up (null: it can): a frame
 * the app can draw, extra XP by the gift's rule, a title with text. Other
 * kinds (a real-world prize) are handed over by the admin.
 */
export function storeItemProblem(
  type: string | null | undefined,
  value: string | null | undefined,
): Exclude<LevelGiftProblem, "type"> | null {
  const kind = type === "DOUBLE_XP" ? "BONUS_XP" : type;
  if (kind !== "AVATAR_FRAME" && kind !== "BONUS_XP" && kind !== "TITLE") return null;
  return levelGiftProblem(kind, value) as Exclude<LevelGiftProblem, "type"> | null;
}

/**
 * The API's messages for a level gift or a store item set up wrongly, made
 * from the rule's own limits so they never say something else. Each has its
 * line in the apps' message files (ApiErrors), in both languages.
 */
export const LEVEL_GIFT_MESSAGES: Record<LevelGiftProblem | "misconfigured" | "valueWithKind" | "kindWithValue", string> = {
  xp: `Extra XP needs a whole number from 1 to ${LEVEL_GIFT_MAX_XP}`,
  frame: `A frame needs one of the app's frames: ${AVATAR_FRAMES.join(", ")}`,
  title: "A title needs its text",
  type: "Choose what the gift gives: extra XP, a frame or a title",
  misconfigured: "This reward is misconfigured; ask your mosque admin",
  /** A new kind with the old value would give that value as something else ("500" as a title) */
  valueWithKind: "Give the reward's new value with its new kind",
  /** A value sent alone could land under a kind changed elsewhere meanwhile */
  kindWithValue: "Give the reward's kind with its value",
};

/** The limits of a gift's and a store item's fields, kept here so the API, the forms and the messages agree */
export const REWARD_FIELD_LIMITS = {
  /** The highest level a gift can be given at */
  giftLevel: 1000,
  /** The longest name or value text (characters, without the spaces around it) */
  text: 255,
  /** The shortest store item name */
  itemNameMin: 2,
  /** The longest store item icon */
  icon: 50,
} as const;

const { giftLevel, text, itemNameMin, icon } = REWARD_FIELD_LIMITS;

/** The messages of a level gift's form checks on the API (each has its Arabic line there) */
export const MILESTONE_FORM_MESSAGES = {
  level: `A gift's level is a whole number from 1 to ${giftLevel}`,
  title: `A gift needs a name of 1 to ${text} characters`,
  value: `What the gift gives is text of up to ${text} characters`,
  valueMissing: "A gift needs what it gives",
} as const;

/** The largest number an int column holds (a price, stock, limit or level) */
export const INT_COLUMN_MAX = 2147483647;

/** What the API says when a store item's field is set wrong (each has an Arabic line) */
export const STORE_FORM_MESSAGES = {
  name: `An item needs an English name of ${itemNameMin} to ${text} characters`,
  nameAr: `An item needs an Arabic name of ${itemNameMin} to ${text} characters`,
  icon: `An item needs an icon of up to ${icon} characters`,
  number: "Prices, stock, limits and levels are whole numbers within what the app takes (0 or more, and the lowest level is 1)",
  active: "Say whether the item is on sale",
  kind: "Choose what kind of item it is",
  value: `What the item gives is text of 1 to ${text} characters`,
  description: "A description is text",
  stockWithRead: "A new stock is sent with the stock it was read at",
  stockMoved: "The stock changed while saving (a purchase or a restock); check the number and save again",
} as const;

/** An extra-XP number is stored in Western digits, as the app shows numbers ("٣٠٠" as "300") */
export function xpInWesternDigits<T extends { rewardValue?: string | null }>(kind: string | undefined, row: T): T {
  const xp = kind === "BONUS_XP" || kind === "DOUBLE_XP" ? levelGiftXp(row.rewardValue) : null;
  if (xp !== null) row.rewardValue = String(xp);
  return row;
}
