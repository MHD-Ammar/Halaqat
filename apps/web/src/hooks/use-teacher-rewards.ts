"use client";

/**
 * Teacher Rewards Hooks
 *
 * Hooks for fetching teacher-visible reward rules and awarding points.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { SEND_EVEN_OFFLINE } from "@/lib/form-requests";
import { sendOnce } from "@/lib/form-save";

import { useAuth } from "./use-auth";

export interface TeacherRewardRule {
  id: number;
  key: string;
  description: string;
  points: number;
  isCustomEntry: boolean;
  maxCustomValue: number | null;
}

export interface AwardByRuleDto {
  ruleId: number;
  studentId: string;
  sessionId: string;
  customAmount?: number;
}

/**
 * Hook to fetch teacher-visible reward rules
 */
export function useTeacherRewards() {
  return useQuery({
    queryKey: ["points", "rules", "teacher"],
    queryFn: async () => {
      const response = await api.get<TeacherRewardRule[]>("/points/rules/teacher");
      return response.data;
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });
}



/**
 * Hook to fetch teacher's budget for a session
 */
export function useTeacherBudget(sessionId: string) {
  const { user } = useAuth();
  
  return useQuery({
    queryKey: ["points", "budget", sessionId, user?.id],
    queryFn: async () => {
      // API now returns weekly budget, but we still trigger it per session view
      const response = await api.get<{ used: number; limit: number; remaining: number }>(
        "/points/budget",
        { params: { sessionId } },
      );
      return response.data;
    },
    enabled: !!sessionId && sessionId !== "undefined" && !!user?.id,
  });
}

/**
 * Hook to add manual points (used for Undo)
 */
export function useAddManualPoints() {
  const queryClient = useQueryClient();

  return useMutation({
    // (offline, a press fails at once with a message, rather than waiting to go out later on its own)
    ...SEND_EVEN_OFFLINE,
    // (undoing one award: the award's id keeps two undos of the same reward apart)
    mutationFn: async ({ undoes, ...dto }: { studentId: string; amount: number; reason: string; sessionId: string; undoes?: string }) => {
      return sendOnce(`manual:${undoes ?? ""}`, dto, (config) => api.post<{ id: string }>("/points/manual", dto, config));
    },
    // Read again either way: a reward that wasn't confirmed is checked in the points history
    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({ queryKey: ["student", "profile", variables.studentId] });
      queryClient.invalidateQueries({ queryKey: ["student", variables.studentId] });
      queryClient.invalidateQueries({ queryKey: ["points", "budget", variables.sessionId] });
    },
  });
}

/**
 * Hook to award points by rule
 */
export function useAwardReward() {
  const queryClient = useQueryClient();

  return useMutation({
    // (offline, a press fails at once with a message, rather than waiting to go out later on its own)
    ...SEND_EVEN_OFFLINE,
    mutationFn: async (dto: AwardByRuleDto) => {
      // (pressed again after no answer, the same reward is given once)
      return sendOnce("reward", dto, (config) => api.post<{ id: string; amount: number }>("/points/award-by-rule", dto, config));
    },
    // Read again either way: a reward that wasn't confirmed is checked in the points history
    onSettled: (_data, _error, variables) => {
      // Invalidate student points
      queryClient.invalidateQueries({ queryKey: ["student", "profile", variables.studentId] });
      queryClient.invalidateQueries({ queryKey: ["student", variables.studentId] });
      // Invalidate budget
      queryClient.invalidateQueries({ queryKey: ["points", "budget", variables.sessionId] });
    },
  });
}
