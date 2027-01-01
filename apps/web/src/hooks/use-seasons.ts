/**
 * Seasons (ADR 0003): the mosque's 8-week seasons for staff, and the student's
 * season now, its ending and their archive.
 */

import type { MosqueSeasons, SeasonView, StudentSeasons } from "@halaqat/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

export interface SeasonInput {
  name: string;
  story?: string;
  startsOn: string;
}

const KEY = ["seasons"];

export function useSeasons() {
  return useQuery({
    queryKey: KEY,
    queryFn: async () => (await api.get<MosqueSeasons>("/seasons")).data,
  });
}

export function useCreateSeason() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SeasonInput) => (await api.post<SeasonView>("/seasons", input)).data,
    // Read again either way: a save whose answer was lost shows in the list
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateSeason() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...input }: Partial<SeasonInput> & { id: string }) =>
      (await api.patch<SeasonView>(`/seasons/${id}`, input)).data,
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useRemoveSeason() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await api.delete(`/seasons/${id}`);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: KEY }),
  });
}

export function useMySeasons() {
  return useQuery({
    queryKey: ["my-seasons"],
    queryFn: async () => (await api.get<StudentSeasons>("/student-portal/season")).data,
    staleTime: 60 * 1000,
  });
}
