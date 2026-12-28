/** The supervisor's early warning list: students who need a look, with a step each. */

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

export type AlertKind = "ABSENT_TWICE" | "NO_RECITATION" | "QUALITY_DROP";

export interface StudentAlerts {
  studentId: string;
  studentName: string;
  circleId: string;
  circleName: string;
  alerts: { kind: AlertKind; count?: number }[];
}

export function useAlerts() {
  return useQuery({
    queryKey: ["alerts"],
    queryFn: async () => (await api.get<StudentAlerts[]>("/analytics/alerts")).data,
    staleTime: 5 * 60 * 1000,
  });
}
