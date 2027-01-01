/** The student's daily reminder (ADR 0004) */

import type { ReminderSettings } from "@halaqat/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

const KEY = ["my-reminder"];

/** The reminder, and whether this device (by its push endpoint, once known) gets it */
export function useMyReminder(endpoint: string | null | undefined) {
  return useQuery({
    queryKey: [...KEY, endpoint ?? null],
    queryFn: async () =>
      (await api.get<ReminderSettings>("/student-portal/reminder", { params: endpoint ? { endpoint } : undefined })).data,
    // (waits until the device has looked for its own subscription)
    enabled: endpoint !== undefined,
  });
}

/** Saves the time (null turns it off); the answer is kept for the device named, so the sheet shows it at once */
export function useSetReminder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ time, endpoint }: { time: string | null; endpoint: string | null }) =>
      (await api.put<ReminderSettings>("/student-portal/reminder", { time }, { params: endpoint ? { endpoint } : undefined })).data,
    onSuccess: (answer, { endpoint }) => queryClient.setQueryData([...KEY, endpoint], answer),
    // (after a failure every answer is asked again, since the server may have saved it anyway)
    onSettled: (_answer, error, { endpoint }) =>
      queryClient.invalidateQueries({ queryKey: KEY, predicate: (query) => !!error || query.queryKey[1] !== endpoint }),
  });
}
