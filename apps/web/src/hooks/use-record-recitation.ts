"use client";

/**
 * useRecordRecitation Hook
 *
 * Mutation hook for recording bulk page recitations.
 */

import { RecitationType, RecitationQuality } from "@halaqat/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { SEND_EVEN_OFFLINE } from "@/lib/form-requests";
import { sendOnce } from "@/lib/form-save";

import { PLANS_KEY } from "./use-memorization-plan";

/**
 * Single page recitation detail
 */
export interface PageDetail {
  pageNumber: number;
  quality: RecitationQuality;
  type: RecitationType;
}

/**
 * Bulk recitation request DTO
 */
export interface BulkRecitationDto {
  studentId: string;
  sessionId: string;
  details: PageDetail[];
}

/**
 * Bulk recitation response
 */
interface BulkRecitationResponse {
  recitations: unknown[];
  totalPointsAwarded: number;
  pageCount: number;
}

/**
 * Hook for recording bulk page recitations
 */
export function useRecordRecitation() {
  const queryClient = useQueryClient();

  return useMutation({
    // (offline, a press fails at once with a message, rather than waiting to go out later on its own)
    ...SEND_EVEN_OFFLINE,
    mutationFn: async (dto: BulkRecitationDto) => {
      // Guard against invalid IDs
      if (!dto.studentId || dto.studentId === "undefined")
        throw new Error("Invalid studentId");
      if (!dto.sessionId || dto.sessionId === "undefined")
        throw new Error("Invalid sessionId");

      // (pressed again after no answer, the same recitation is recorded once)
      return sendOnce("recitation", dto, (config) => api.post<BulkRecitationResponse>("/progress/recitations/bulk", dto, config));
    },
    // Read again either way: a save that wasn't confirmed is checked in the student's record
    onSettled: (_data, _error, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["student", "profile", variables.studentId],
      });
      queryClient.invalidateQueries({ queryKey: ["student", variables.studentId] });
      queryClient.invalidateQueries({ queryKey: ["session"] });
      queryClient.invalidateQueries({ queryKey: ["recitations"] });
      queryClient.invalidateQueries({ queryKey: [PLANS_KEY] });
    },
  });
}

export type { BulkRecitationResponse as RecordRecitationResult };
