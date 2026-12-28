/**
 * What a new mosque gets on day one, so it works without anyone digging
 * through settings: a small store.
 * Point rules come from POINT_RULE_DATA; quests, milestones, achievements and
 * league tiers are the shared platform defaults.
 */

import { StoreItemType } from "@halaqat/types";

export const STARTER_STORE_ITEMS = [
  {
    name: "Gold Frame", nameAr: "إطار ذهبي", type: StoreItemType.AVATAR_FRAME, xpCost: 500, rewardValue: "gold", icon: "🖼️", minLevel: 5, maxPerStudent: 1,
    description: "A gold frame around your avatar", descriptionAr: "إطار ذهبي حول صورتك",
  },
  {
    name: "Emerald Frame", nameAr: "إطار زمردي", type: StoreItemType.AVATAR_FRAME, xpCost: 750, rewardValue: "emerald", icon: "💚", minLevel: 7, maxPerStudent: 1,
    description: "An emerald frame around your avatar", descriptionAr: "إطار زمردي حول صورتك",
  },
  {
    name: "Title: Seeker of Knowledge", nameAr: "لقب طالب العلم", type: StoreItemType.TITLE, xpCost: 300, rewardValue: "طالب العلم", icon: "⭐", minLevel: 5, maxPerStudent: 1,
    description: "Show this title on your profile", descriptionAr: "يظهر هذا اللقب على ملفك",
  },
] as const;
