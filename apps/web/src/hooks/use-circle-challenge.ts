/**
 * Circle challenges: a goal the whole circle works toward together, each
 * student's share capped per week (reference study, part 5).
 */

import type { CircleChallengeMetric } from "@halaqat/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

export interface CircleChallenge {
  id: string;
  circleId: string;
  metric: CircleChallengeMetric;
  target: number;
  weeklyCap: number;
  startDate: string;
  endDate: string;
  reward: string | null;
  /** The circle's progress, each student's weeks capped */
  progress: number;
  reached: boolean;
}

export interface CircleChallenges {
  /** The mosque's today */
  today: string;
  /** Students in the circle now, to suggest a weekly cap */
  students: number;
  challenges: CircleChallenge[];
}

export interface MyCircleGoal {
  today: string;
  current: (CircleChallenge & { myWeek: number }) | null;
  /** Goals the circle reached while the student took part */
  badges: CircleChallenge[];
}

export type CircleChallengeInput = Pick<CircleChallenge, "metric" | "target" | "weeklyCap" | "startDate" | "endDate"> & {
  reward?: string;
};

const key = (circleId: string | null | undefined) => ["circle-challenges", circleId];

export function useCircleChallenges(circleId: string | null | undefined) {
  return useQuery({
    queryKey: key(circleId),
    queryFn: async () => (await api.get<CircleChallenges>(`/circles/${circleId}/challenges`)).data,
    enabled: !!circleId,
  });
}

export function useCreateCircleChallenge(circleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CircleChallengeInput) =>
      (await api.post<CircleChallenge>(`/circles/${circleId}/challenges`, input)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(circleId) }),
  });
}

export function useRemoveCircleChallenge(circleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (challengeId: string) => {
      await api.delete(`/circles/${circleId}/challenges/${challengeId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(circleId) }),
  });
}

/** The signed-in student's circle goal and circle badges. */
export function useMyCircleGoal() {
  return useQuery({
    queryKey: ["my-circle-goal"],
    queryFn: async () => (await api.get<MyCircleGoal>("/student-portal/circle-goal")).data,
    staleTime: 60 * 1000,
  });
}
