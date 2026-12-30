"use client";

import type { QuestCategory } from "@halaqat/types";
import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

import { useUserProfile } from "./use-user-profile";

export interface Achievement {
  id: string;
  title: string;
  description: string;
  /** English text, where the badge has it (the platform's do) */
  titleEn: string | null;
  descriptionEn: string | null;
  badgeIcon: string;
  criteriaType: string;
  criteriaTarget: number;
  criteriaCategory: QuestCategory | null;
  isUnlocked: boolean;
  unlockedAt: string | null;
  rarity: "COMMON" | "RARE" | "EPIC" | "LEGENDARY";
  /** Null when the server couldn't read it this time */
  currentProgress: number | null;
  progressPercent: number;
}

export const achievementKeys = {
  all: ["student-achievements"] as const,
};

export function useStudentAchievements(options: { refetchOnMount?: boolean | "always" } = {}) {
  const { data: userProfile, isLoading: isProfileLoading } = useUserProfile();

  const query = useQuery({
    ...options,
    queryKey: achievementKeys.all,
    queryFn: async () => {
      const response = await api.get<Achievement[]>("/student-portal/achievements");
      return response.data;
    },
    enabled: !!userProfile && userProfile.role === "STUDENT",
    staleTime: 5 * 60 * 1000,
  });

  return {
    ...query,
    isLoading: isProfileLoading || query.isLoading,
  };
}
