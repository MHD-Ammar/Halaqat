/**
 * What a new mosque gets on day one, so it works without anyone digging
 * through settings: a small store and a year-round daily challenge.
 * Point rules come from POINT_RULE_DATA; quests, milestones, achievements and
 * league tiers are the shared platform defaults.
 */

import { RAMADAN_FORM, StoreItemType } from "@halaqat/types";

export const STARTER_STORE_ITEMS = [
  {
    name: "Streak Shield", nameAr: "درع الحماية", type: StoreItemType.STREAK_SHIELD, xpCost: 200, rewardValue: "1", icon: "🛡️", minLevel: 3, maxPerStudent: 3,
    description: "Protects your streak for one missed day", descriptionAr: "يحمي سلسلة أيامك إذا فاتك يوم",
  },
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

/** Questions of the year-round daily challenge: the Ramadan form without its Ramadan-only parts. */
const RAMADAN_ONLY_QUESTIONS = new Set(["taraweeh"]);

/**
 * A year-round daily challenge that runs for one year. It starts the day
 * before today's UTC date, so it is already open on the mosque's local "today"
 * whatever its time zone (submissions use the user's local date).
 */
export function starterCampaign(now: Date = new Date()) {
  const start = new Date(now);
  start.setUTCDate(start.getUTCDate() - 1);
  const end = new Date(start);
  end.setUTCFullYear(end.getUTCFullYear() + 1);
  return {
    title: "التحدي اليومي",
    startDate: start.toISOString().slice(0, 10),
    endDate: end.toISOString().slice(0, 10),
    isActive: true,
    formConfig: {
      submitted_xp: 5,
      questions: RAMADAN_FORM.filter((q) => !RAMADAN_ONLY_QUESTIONS.has(q.id)),
    },
  };
}
