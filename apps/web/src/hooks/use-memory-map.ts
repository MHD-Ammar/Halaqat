/**
 * The stability map: how well a student holds each juz (0 to 100) and each
 * memorized page, worked out from the teacher's recitations.
 */

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

import { PLANS_KEY } from "./use-memorization-plan";

export type StabilityLabel = "stable" | "soon" | "calling";

export interface JuzStability {
  juz: number;
  /** null when no page of the juz is memorized yet */
  score: number | null;
  label: StabilityLabel | null;
  learnedPages: number;
  totalPages: number;
  /** Change since a week ago, when both have a score */
  change: number | null;
}

export interface MemoryMap {
  juz: JuzStability[];
  pages: Array<{ page: number; score: number; label: StabilityLabel }>;
}

// Under the plans key, so a recorded recitation refreshes the map with the plan
const memoryKey = (...rest: unknown[]) => [PLANS_KEY, "memory", ...rest];

/** A student's map (staff). */
export function useStudentMemory(studentId: string | undefined) {
  return useQuery({
    queryKey: memoryKey("student", studentId),
    queryFn: async () => (await api.get<MemoryMap>(`/memory/student/${studentId}`)).data,
    enabled: !!studentId,
  });
}

/** The signed-in student's own map. */
export function useMyMemory() {
  return useQuery({
    queryKey: memoryKey("mine"),
    queryFn: async () => (await api.get<MemoryMap>("/student-portal/memory")).data,
  });
}
