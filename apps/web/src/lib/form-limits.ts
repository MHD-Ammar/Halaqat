import { REWARD_FIELD_LIMITS } from "@halaqat/types";

/** The limits form and API messages name ({level}, {text}, {min}, {icon}), from the shared rule */
export const limitValues = {
  level: String(REWARD_FIELD_LIMITS.giftLevel),
  text: String(REWARD_FIELD_LIMITS.text),
  min: String(REWARD_FIELD_LIMITS.itemNameMin),
  icon: String(REWARD_FIELD_LIMITS.icon),
};
