/**
 * Review at home: the student marks the pages they reviewed today, once a
 * day, for small activity points. It never changes how well a page is held.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { refreshAfterXp } from "@/hooks/refresh-after-xp";
import { type Achievement } from "@/hooks/use-student-achievements";
import { api } from "@/lib/api";

export interface HomeReviewToday {
  /** The mosque's today */
  today: string;
  /** Today's pages, or null when not marked yet */
  pages: number[] | null;
  /** The activity points one day's review gives */
  xp: number;
}

export interface HomeReviewRecorded extends HomeReviewToday {
  levelUp: boolean;
  /** The level and everything earned after the points */
  currentLevel: number;
  earnedXp: number;
  /** The level gifts these points reached */
  unlockedMilestones: unknown[];
  /** The badges these points reached */
  newAchievements: Achievement[];
}

const HOME_REVIEW_KEY = ["student-portal", "home-review"];

/** The signed-in student's review at home today. */
export function useHomeReview() {
  return useQuery({
    queryKey: HOME_REVIEW_KEY,
    queryFn: async () => (await api.get<HomeReviewToday>("/student-portal/home-review")).data,
    staleTime: 60 * 1000,
  });
}

/** Marks today's review at home. */
export function useRecordHomeReview() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (pages: number[]) =>
      (await api.post<HomeReviewRecorded>("/student-portal/home-review", { pages })).data,
    onSuccess: (data) => {
      queryClient.setQueryData<HomeReviewToday>(HOME_REVIEW_KEY, { today: data.today, pages: data.pages, xp: data.xp });
      // The points show in the level and the balance, and can bring gifts and badges
      refreshAfterXp(queryClient);
    },
    // Marked already (another device, or an old screen): show what is saved
    onError: () => queryClient.invalidateQueries({ queryKey: HOME_REVIEW_KEY }),
  });
}
