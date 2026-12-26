/**
 * Parents' links to a student's weekly report: staff make, stop and annotate
 * them; a parent opens the report with the link and the code on the card.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { PlanToday } from "@/hooks/use-memorization-plan";
import { api, publicApi } from "@/lib/api";

export interface ParentLinkInfo {
  token: string | null;
  createdAt: string | null;
  teacherNote: string | null;
  whatsapp: string | null;
}

interface AttendanceCount {
  present: number;
  late: number;
  absent: number;
  excused: number;
}

export interface ParentReport {
  studentName: string;
  circleName: string | null;
  mosqueName: string;
  weekStart: string;
  today: string;
  attendance: { thisWeek: AttendanceCount; lastFourWeeks: AttendanceCount };
  newPages: { thisWeek: number; lastFourWeeks: number };
  reviewedPages: { thisWeek: number };
  plan: PlanToday;
  teacherNote: string | null;
  noteUpdatedAt: string | null;
}

const key = (studentId: string) => ["parent-access", studentId];

/** The page a parent opens, for a link's secret */
export function parentReportUrl(token: string, locale: string): string {
  return `${window.location.origin}/${locale}/parent/${token}`;
}

/** A student's parent link and the teacher's note (staff). */
export function useParentLink(studentId: string) {
  return useQuery({
    queryKey: key(studentId),
    queryFn: async () => (await api.get<ParentLinkInfo>(`/parent-access/student/${studentId}`)).data,
  });
}

/** Make a new link and code; the code is in the answer only this once. */
export function useIssueParentLink(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => (await api.post<{ token: string; code: string }>(`/parent-access/student/${studentId}`)).data,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(studentId) }),
  });
}

/** Stop a student's parent link. */
export function useRevokeParentLink(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await api.delete(`/parent-access/student/${studentId}`);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(studentId) }),
  });
}

/** Save the teacher's note for the parents. */
export function useSaveParentNote(studentId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (note: string) => {
      await api.put(`/parent-access/student/${studentId}/note`, { note });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: key(studentId) }),
  });
}

/** A parent opens the report, with the code or the key their device kept. */
export function useOpenParentReport() {
  return useMutation({
    mutationFn: async (body: { token: string; code?: string; remember?: string }) =>
      (await publicApi.post<{ report: ParentReport; remember: string }>("/parent/report", body)).data,
  });
}
