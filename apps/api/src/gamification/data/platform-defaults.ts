/**
 * Platform defaults: quests, level milestones, achievements and league tiers
 * every mosque sees from day one (mosque_id NULL = shared, read-only for
 * mosque admins). Fixed ids, so inserting them again changes nothing and an
 * id never points at two different rows.
 */

import { QuestCategory, QuestFrequency } from "@halaqat/types";

import { AchievementCriteriaType, AchievementRarity } from "../entities/achievement.entity";
import { RewardType } from "../entities/milestone-reward.entity";

export const PLATFORM_QUESTS = [
  { id: "91111111-1111-4111-a111-111111111111", title: "صلاة الفجر في المسجد", category: QuestCategory.PRAYER, frequency: QuestFrequency.DAILY, xpReward: 20, icon: "🕌" },
  { id: "92222222-2222-4222-a222-222222222222", title: "ورد القرآن اليومي", category: QuestCategory.QURAN, frequency: QuestFrequency.DAILY, xpReward: 15, icon: "📖" },
  { id: "93333333-3333-4333-a333-333333333333", title: "أذكار الصباح والمساء", category: QuestCategory.ADHKAR, frequency: QuestFrequency.DAILY, xpReward: 10, icon: "📿" },
  { id: "94444444-4444-4444-a444-444444444444", title: "حفظ سورة الكهف", category: QuestCategory.QURAN, frequency: QuestFrequency.WEEKLY, xpReward: 100, icon: "🌟" },
  { id: "95555555-5555-4555-a555-555555555555", title: "مراجعة المحفوظ", category: QuestCategory.QURAN, frequency: QuestFrequency.DAILY, xpReward: 15, icon: "🔁" },
  { id: "96666666-6666-4666-a666-666666666666", title: "بر الوالدين", category: QuestCategory.BEHAVIOR, frequency: QuestFrequency.DAILY, xpReward: 10, icon: "🤲" },
] as const;

export const PLATFORM_MILESTONES = [
  { id: "91111111-1111-4111-a111-111111111111", targetLevel: 2, title: "صندوق المبتدئين", rewardType: RewardType.BONUS_XP, rewardValue: "100" },
  { id: "92222222-2222-4222-a222-222222222222", targetLevel: 5, title: "صندوق المثابر", rewardType: RewardType.BONUS_XP, rewardValue: "300" },
  { id: "93333333-3333-4333-a333-333333333333", targetLevel: 10, title: "الصندوق الفضي", rewardType: RewardType.BONUS_XP, rewardValue: "500" },
  { id: "94444444-4444-4444-a444-444444444444", targetLevel: 15, title: "الصندوق الذهبي", rewardType: RewardType.BONUS_XP, rewardValue: "750" },
  { id: "95555555-5555-4555-a555-555555555555", targetLevel: 20, title: "صندوق الحافظ", rewardType: RewardType.BONUS_XP, rewardValue: "1000" },
] as const;

export const PLATFORM_ACHIEVEMENTS = [
  { id: "91111111-1111-4111-a111-111111111111", title: "فارس الفجر", badgeIcon: "🏅", criteriaType: AchievementCriteriaType.STREAK_DAYS, criteriaTarget: 7, criteriaCategory: null, rarity: AchievementRarity.COMMON, description: "واظب على أداء المهام 7 أيام متتالية" },
  { id: "92222222-2222-4222-a222-222222222222", title: "القارئ الماهر", badgeIcon: "📚", criteriaType: AchievementCriteriaType.TOTAL_QUESTS_CATEGORY, criteriaTarget: 50, criteriaCategory: QuestCategory.QURAN, rarity: AchievementRarity.RARE, description: "أكمل 50 مهمة في القرآن الكريم" },
  { id: "93333333-3333-4333-a333-333333333333", title: "شعلة النشاط", badgeIcon: "🔥", criteriaType: AchievementCriteriaType.TOTAL_XP, criteriaTarget: 1000, criteriaCategory: null, rarity: AchievementRarity.COMMON, description: "اجمع 1000 نقطة خبرة" },
  { id: "94444444-4444-4444-a444-444444444444", title: "رفيق المسجد", badgeIcon: "🕌", criteriaType: AchievementCriteriaType.TOTAL_QUESTS_CATEGORY, criteriaTarget: 30, criteriaCategory: QuestCategory.PRAYER, rarity: AchievementRarity.RARE, description: "أكمل 30 مهمة صلاة" },
  { id: "95555555-5555-4555-a555-555555555555", title: "الثابت", badgeIcon: "💎", criteriaType: AchievementCriteriaType.STREAK_DAYS, criteriaTarget: 30, criteriaCategory: null, rarity: AchievementRarity.EPIC, description: "واظب 30 يوماً متتالية" },
  { id: "96666666-6666-4666-a666-666666666666", title: "نجم الحلقة", badgeIcon: "👑", criteriaType: AchievementCriteriaType.TOTAL_XP, criteriaTarget: 5000, criteriaCategory: null, rarity: AchievementRarity.LEGENDARY, description: "اجمع 5000 نقطة خبرة" },
] as const;

export const LEAGUE_TIERS = [
  { rank: 1, name: "Bronze", nameAr: "البرونزي", icon: "🥉", color: "amber", promotionSlots: 10, relegationSlots: 0, xpBonus: 0 },
  { rank: 2, name: "Silver", nameAr: "الفضي", icon: "🥈", color: "slate", promotionSlots: 8, relegationSlots: 5, xpBonus: 50 },
  { rank: 3, name: "Gold", nameAr: "الذهبي", icon: "🥇", color: "yellow", promotionSlots: 5, relegationSlots: 5, xpBonus: 100 },
  { rank: 4, name: "Diamond", nameAr: "الماسي", icon: "💎", color: "cyan", promotionSlots: 3, relegationSlots: 5, xpBonus: 250 },
  { rank: 5, name: "Champions", nameAr: "الأبطال", icon: "👑", color: "violet", promotionSlots: 0, relegationSlots: 5, xpBonus: 500 },
] as const;
