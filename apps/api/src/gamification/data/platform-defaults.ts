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
  { id: "91111111-1111-4111-a111-111111111111", targetLevel: 2, title: "هدية المبتدئين", titleEn: "Starter gift", rewardType: RewardType.BONUS_XP, rewardValue: "100" },
  { id: "92222222-2222-4222-a222-222222222222", targetLevel: 5, title: "هدية المثابر", titleEn: "Steady gift", rewardType: RewardType.BONUS_XP, rewardValue: "300" },
  { id: "93333333-3333-4333-a333-333333333333", targetLevel: 10, title: "الهدية الفضية", titleEn: "Silver gift", rewardType: RewardType.BONUS_XP, rewardValue: "500" },
  { id: "94444444-4444-4444-a444-444444444444", targetLevel: 15, title: "الهدية الذهبية", titleEn: "Gold gift", rewardType: RewardType.BONUS_XP, rewardValue: "750" },
  { id: "95555555-5555-4555-a555-555555555555", targetLevel: 20, title: "هدية الحافظ", titleEn: "Hafiz gift", rewardType: RewardType.BONUS_XP, rewardValue: "1000" },
] as const;

export const PLATFORM_ACHIEVEMENTS = [
  { id: "92222222-2222-4222-a222-222222222222", title: "القارئ الماهر", badgeIcon: "📚", criteriaType: AchievementCriteriaType.TOTAL_QUESTS_CATEGORY, criteriaTarget: 50, criteriaCategory: QuestCategory.QURAN, rarity: AchievementRarity.RARE, description: "أكمل 50 مهمة في القرآن الكريم", titleEn: "Skilled Reader", descriptionEn: "Complete 50 Quran quests" },
  { id: "93333333-3333-4333-a333-333333333333", title: "شعلة النشاط", badgeIcon: "🔥", criteriaType: AchievementCriteriaType.TOTAL_XP, criteriaTarget: 1000, criteriaCategory: null, rarity: AchievementRarity.COMMON, description: "اجمع 1000 نقطة خبرة", titleEn: "Spark of Energy", descriptionEn: "Earn 1000 XP" },
  { id: "94444444-4444-4444-a444-444444444444", title: "رفيق المسجد", badgeIcon: "🕌", criteriaType: AchievementCriteriaType.TOTAL_QUESTS_CATEGORY, criteriaTarget: 30, criteriaCategory: QuestCategory.PRAYER, rarity: AchievementRarity.RARE, description: "أكمل 30 مهمة صلاة", titleEn: "Mosque Companion", descriptionEn: "Complete 30 prayer quests" },
  { id: "96666666-6666-4666-a666-666666666666", title: "نجم الحلقة", badgeIcon: "👑", criteriaType: AchievementCriteriaType.TOTAL_XP, criteriaTarget: 5000, criteriaCategory: null, rarity: AchievementRarity.LEGENDARY, description: "اجمع 5000 نقطة خبرة", titleEn: "Star of the Circle", descriptionEn: "Earn 5000 XP" },
  // Badges for real achievements (reference study, part 5): never for opening the app
  { id: "97777777-7777-4777-a777-777777777777", title: "ثبّت جزءاً", badgeIcon: "📖", criteriaType: AchievementCriteriaType.JUZ_HELD, criteriaTarget: 1, criteriaCategory: null, rarity: AchievementRarity.EPIC, description: "احفظ جزءاً كاملاً وثبّته حتى يصير ثباته 85 أو أكثر", titleEn: "A Juz' Held", descriptionEn: "Memorize a whole juz' and hold it until its stability reaches 85 or more" },
  { id: "98888888-8888-4888-a888-888888888888", title: "أربعة أسابيع التزام", badgeIcon: "🗓️", criteriaType: AchievementCriteriaType.COMMITMENT_WEEKS, criteriaTarget: 4, criteriaCategory: null, rarity: AchievementRarity.RARE, description: "أتمّ التزامك الأسبوعي كاملاً أربعة أسابيع، ولو لم تكن متتالية", titleEn: "Four Weeks of Commitment", descriptionEn: "Keep your weekly commitment in full for four weeks, even if not in a row" },
  { id: "99999999-9999-4999-a999-999999999999", title: "رجعت", badgeIcon: "🌱", criteriaType: AchievementCriteriaType.COMEBACKS, criteriaTarget: 1, criteriaCategory: null, rarity: AchievementRarity.COMMON, description: "ارجع إلى حلقتك بعد غياب، فالرجوع أهم شيء", titleEn: "Back Again", descriptionEn: "Come back to your circle after an absence: coming back is what matters most" },
] as const;

export const LEAGUE_TIERS = [
  { rank: 1, name: "Bronze", nameAr: "البرونزي", icon: "🥉", color: "amber", promotionSlots: 10, xpBonus: 0 },
  { rank: 2, name: "Silver", nameAr: "الفضي", icon: "🥈", color: "slate", promotionSlots: 8, xpBonus: 50 },
  { rank: 3, name: "Gold", nameAr: "الذهبي", icon: "🥇", color: "yellow", promotionSlots: 5, xpBonus: 100 },
  { rank: 4, name: "Diamond", nameAr: "الماسي", icon: "💎", color: "cyan", promotionSlots: 3, xpBonus: 250 },
  { rank: 5, name: "Champions", nameAr: "الأبطال", icon: "👑", color: "violet", promotionSlots: 0, xpBonus: 500 },
] as const;
