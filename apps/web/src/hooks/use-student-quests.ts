"use client";

/**
 * useStudentQuests Hook
 *
 * React Query hook for managing student quests:
 * - Granular quests (useStudentQuests): fetch grouped quests with completion status
 * - Complete individual quest (useCompleteQuest): POST complete, invalidates quests & profile
 */

import type { QuestCategory } from "@halaqat/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { refreshAfterXp } from "@/hooks/refresh-after-xp";
import { api } from "@/lib/api";

import { useUserProfile } from "./use-user-profile";

// --- Types ---

export interface QuestWithCompletion {
  id: string;
  title: string;
  description: string | null;
  category: QuestCategory;
  frequency: string;
  xpReward: number;
  icon: string;
  isCompleted: boolean;
  circleId: string | null;
  target: number;
  targetUnit: string | null;
  currentProgress: number;
}

export type GroupedQuestsResponse = Record<QuestCategory, QuestWithCompletion[]>;

export interface CompleteQuestResponse {
  success: true;
  earnedXp: number;
  baseXp: number;
  multiplier: number;
  /** The store balance after the quest */
  newTotalXp: number;
  /** Everything earned after the quest; the level follows it */
  newEarnedXp: number;
  levelUp: boolean;
  newLevel: number;
  /** The level gifts this quest's XP reached */
  unlockedMilestones?: unknown[];
  newAchievements?: {
    id: string;
    title: string;
    description: string;
    badgeIcon: string;
    criteriaType?: string;
    criteriaTarget?: number;
    criteriaCategory?: QuestCategory | null;
    isUnlocked?: boolean;
    unlockedAt?: string | null;
  }[];
}

export interface LogProgressResponse {
  currentProgress: number;
  target: number;
  justCompleted: boolean;
  earnedXp?: number;
  baseXp?: number;
  multiplier?: number;
  newTotalXp?: number;
  newEarnedXp?: number;
  levelUp?: boolean;
  newLevel?: number;
  unlockedMilestones?: unknown[];
  /** The badges the finishing step earned */
  newAchievements?: CompleteQuestResponse["newAchievements"];
}

// --- Query Keys ---

export const studentQuestKeys = {
  all: ["student-quests"] as const,
  quests: () => [...studentQuestKeys.all, "grouped"] as const,
};

// --- Hooks ---

/**
 * Fetch all quests grouped by category with completion status
 */
export function useStudentQuests() {
  const { data: userProfile, isLoading: isProfileLoading } = useUserProfile();

  const query = useQuery({
    queryKey: studentQuestKeys.quests(),
    queryFn: async () => {
      const response = await api.get<GroupedQuestsResponse>(
        "/student-portal/quests",
      );
      return response.data;
    },
    enabled: !!userProfile && userProfile.role === "STUDENT",
    staleTime: 2 * 60 * 1000, // 2 minutes
  });

  return {
    ...query,
    isLoading: isProfileLoading || query.isLoading,
  };
}

/**
 * Complete a quest mutation. On success invalidates useStudentQuests and useUserProfile.
 */
export function useCompleteQuest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (questId: string) => {
      const response = await api.post<CompleteQuestResponse>(
        `/student-portal/quests/${questId}/complete`,
      );
      return response.data;
    },
    // A finished quest's XP can bring a level, gifts and badges
    onSuccess: () => refreshAfterXp(queryClient),
  });
}

/**
 * Log quest progress mutation.
 */
export function useLogQuestProgress() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      questId,
      amount = 1,
    }: {
      questId: string;
      amount?: number;
    }) => {
      const response = await api.post<LogProgressResponse>(
        `/student-portal/quests/${questId}/log-progress`,
        { amount },
      );
      return response.data;
    },
    onSuccess: (data) => {
      // Only the step that finishes the quest gives XP
      if (data.justCompleted) refreshAfterXp(queryClient);
      else void queryClient.invalidateQueries({ queryKey: studentQuestKeys.all });
    },
  });
}
