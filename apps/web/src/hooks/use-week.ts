/**
 * The weekly commitment (Saturday to Friday) and the circle's rest days that
 * the teacher declares (ADR 0002).
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

export interface WeekDay {
  date: string;
  planned: boolean;
  rest: boolean;
  kept: boolean;
}

export interface StudentWeek {
  today: string;
  weekStart: string;
  weekEnd: string;
  /** Days in this week's goal; 0 in a week of rest */
  goal: number;
  /** Days kept toward the goal */
  done: number;
  days: WeekDay[];
  comebacks: number;
  cameBackThisWeek: boolean;
}

export interface RestDays {
  id: string;
  circleId: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

/** A circle's rest days from this week on, and the mosque's today */
export interface CircleRestDays {
  today: string;
  restDays: RestDays[];
}

export type RestDaysInput = Pick<RestDays, "startDate" | "endDate"> & { reason?: string };

const WEEK_KEY = "student-week";
const restDaysKey = (circleId: string | null | undefined) => ["rest-days", circleId];

/** The signed-in student's week. */
export function useMyWeek() {
  return useQuery({
    queryKey: [WEEK_KEY],
    queryFn: async () => (await api.get<StudentWeek>("/student-portal/week")).data,
    staleTime: 60 * 1000,
  });
}

/** A circle's rest days from this week on. */
export function useRestDays(circleId: string | null | undefined) {
  return useQuery({
    queryKey: restDaysKey(circleId),
    queryFn: async () => (await api.get<CircleRestDays>(`/circles/${circleId}/rest-days`)).data,
    enabled: !!circleId,
  });
}

export function useAddRestDays(circleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RestDaysInput) => (await api.post<RestDays>(`/circles/${circleId}/rest-days`, input)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: restDaysKey(circleId) }),
  });
}

export function useRemoveRestDays(circleId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (restDayId: string) => {
      await api.delete(`/circles/${circleId}/rest-days/${restDayId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: restDaysKey(circleId) }),
  });
}
