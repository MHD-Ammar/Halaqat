import { useMutation, useMutationState, useQuery, useQueryClient } from "@tanstack/react-query";

import { refreshAfterXp } from "@/hooks/refresh-after-xp";
import { type Achievement } from "@/hooks/use-student-achievements";
import { api } from "@/lib/api";

type RewardType = "BONUS_XP" | "AVATAR_FRAME" | "TITLE";

export interface MilestoneReward {
  id: string;
  targetLevel: number;
  title: string;
  /** The English name, where the gift has one */
  titleEn?: string | null;
  rewardType: RewardType | string;
  rewardValue: string;
}

export interface StudentMilestone {
  id: string;
  studentId: string;
  milestoneId: string;
  isClaimed: boolean;
  unlockedAt: string | null;
  milestone: MilestoneReward;
}

export const useStudentMilestones = () => {
  return useQuery<StudentMilestone[]>({
    queryKey: ["student-milestones"],
    queryFn: async () => {
      const { data } = await api.get("/student-portal/milestones");
      return data;
    },
  });
};

/** What a claimed gift changed: a bonus XP gift can lift the level */
export interface ClaimMilestoneResult {
  /** What the claim gave, as the server applied it */
  rewardDetails?: { type: string; value: string };
  newTotalXp: number;
  newEarnedXp: number;
  newLevel: number;
  levelUp: boolean;
  unlockedMilestones: unknown[];
  /** The badges the gift's XP earned */
  newAchievements?: Achievement[];
}

/** Claims on their way, so every list of gifts can tell which gift is being claimed */
export const CLAIM_MILESTONE_KEY = ["claim-milestone"];

/** What a claim's answer shows: the gift's window, or why it failed */
export interface ClaimAnswers {
  claimed: (gift: StudentMilestone, result: ClaimMilestoneResult) => void;
  failed: (error: unknown) => void;
}

/** The ids of the gifts with a claim on its way, in any list */
export const useGiftsBeingClaimed = (): Set<string> =>
  new Set(
    useMutationState({
      filters: { mutationKey: CLAIM_MILESTONE_KEY, status: "pending" },
      select: (mutation) => (mutation.state.variables as StudentMilestone | undefined)?.id ?? "",
    }),
  );

/**
 * Claims a level gift. `answers` show its outcome: they are given to the hook
 * (not to each claim), so they still run when the list that asked is gone.
 */
export const useClaimMilestone = (answers?: ClaimAnswers) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: CLAIM_MILESTONE_KEY,
    mutationFn: async (gift: StudentMilestone) => {
      const { data } = await api.post<ClaimMilestoneResult>(`/student-portal/milestones/${gift.id}/claim`);
      return data;
    },
    onSuccess: (result, gift) => {
      // Every list shows the gift claimed at once, before the list is read again
      queryClient.setQueryData<StudentMilestone[]>(["student-milestones"], (list) =>
        list?.map((item) => (item.id === gift.id ? { ...item, isClaimed: true } : item)),
      );
      answers?.claimed(gift, result);
      // (not awaited: the claim's own answer shows at once)
      refreshAfterXp(queryClient);
    },
    onError: (error) => {
      answers?.failed(error);
      // A gift claimed meanwhile (another tab) shows as claimed after a failure too
      void queryClient.invalidateQueries({ queryKey: ["student-milestones"] });
    },
  });
};
