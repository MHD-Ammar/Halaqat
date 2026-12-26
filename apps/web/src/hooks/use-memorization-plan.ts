/**
 * Memorization plans: a student's plan, and what it says for today (the next
 * lesson and the review that is due), for staff and for the student.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

export type PlanDirection = "forward" | "backward";

export interface MemorizationPlan {
  id: string;
  studentId: string;
  direction: PlanDirection;
  startPage: number;
  targetPage: number | null;
  newPages: number;
  reviewPages: number;
  studyDays: number[];
}

export interface PlanToday {
  plan: MemorizationPlan | null;
  nextLesson: { pages: number[]; half: "first" | "second" | null; done: boolean } | null;
  dueReview: number[];
  progress: { memorized: number; total: number } | null;
  /** Whether today is one of the plan's study days */
  studyDay: boolean;
}

export type PlanInput = Omit<MemorizationPlan, "id" | "studentId">;

/** Every plan query starts with this, so one recorded recitation refreshes them all. */
export const PLANS_KEY = "plans";

/** A student's plan and today's lesson and review (staff). */
export function useStudentPlan(studentId: string | undefined) {
  return useQuery({
    queryKey: [PLANS_KEY, "student", studentId],
    queryFn: async () => (await api.get<PlanToday>(`/plans/student/${studentId}`)).data,
    enabled: !!studentId,
  });
}

/** Today's lesson and review for each student of a circle, by student id. */
export function useCirclePlans(circleId: string | null | undefined) {
  return useQuery({
    queryKey: [PLANS_KEY, "circle", circleId],
    queryFn: async () => (await api.get<Record<string, PlanToday>>(`/plans/circle/${circleId}`)).data,
    enabled: !!circleId,
  });
}

/** The signed-in student's own plan. */
export function useMyPlan() {
  return useQuery({
    queryKey: [PLANS_KEY, "mine"],
    queryFn: async () => (await api.get<PlanToday>("/student-portal/plan")).data,
  });
}

/** Set or change a student's plan. */
export function useSavePlan(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (plan: PlanInput) => (await api.put<PlanToday>(`/plans/student/${studentId}`, plan)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PLANS_KEY] }),
  });
}

/** Remove a student's plan. */
export function useRemovePlan(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api.delete(`/plans/student/${studentId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [PLANS_KEY] }),
  });
}
