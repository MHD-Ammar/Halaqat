"use client";

/**
 * useMushaf Hooks
 *
 * React Query hooks for:
 * 1. Fetching Mushaf pages from QuraniHub (kept in the browser's cache)
 * 2. Reading/writing student Mushaf state from our backend
 * 3. Reading/writing recitation mistakes from our backend
 */

import type {
  MistakeType,
  MushafPage,
  RecitationMistakeDto,
  RecitationQuality,
  RecitationType,
} from "@halaqat/types";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";
import { SEND_EVEN_OFFLINE } from "@/lib/form-requests";
import { sendOnce } from "@/lib/form-save";
import { fetchMushafPage, prefetchAdjacentPages } from "@/services/qurani.service";

import { PLANS_KEY } from "./use-memorization-plan";

// ── QuraniHub Page Hooks ──────────────────────────────────────────

/**
 * Fetch a single Mushaf page with word-level data.
 * Uses QuraniHub API; pages are kept in the browser's cache (ADR 0005).
 *
 * @param pageNumber - Page number (1-604)
 */
export function useMushafPage(pageNumber: number) {
  return useQuery<MushafPage>({
    queryKey: ["mushaf", "page", pageNumber],
    queryFn: () => fetchMushafPage(pageNumber),
    enabled: pageNumber >= 1 && pageNumber <= 604,
    staleTime: 24 * 60 * 60 * 1000, // 24 hours stale time (data rarely changes)
    gcTime: Infinity, // Never garbage-collect Quran data
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    retry: 2,
  });
}

// ── Backend: Mushaf State Hooks ───────────────────────────────────

interface MushafState {
  id: string;
  studentId: string;
  lastPageNumber: number;
  lastSurahNumber: number | null;
  lastAyahNumber: number | null;
}

/**
 * Get the current student's Mushaf state (last reading position).
 */
export function useMyMushafState() {
  return useQuery<MushafState>({
    queryKey: ["mushaf", "state", "me"],
    queryFn: async () => {
      const response = await api.get("/mushaf/state");
      return response.data;
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
  });
}

/**
 * Get a specific student's Mushaf state (teacher view).
 */
export function useStudentMushafState(studentId: string) {
  return useQuery<MushafState>({
    queryKey: ["mushaf", "state", studentId],
    queryFn: async () => {
      const response = await api.get(`/mushaf/state/${studentId}`);
      return response.data;
    },
    enabled: !!studentId,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Update the current student's Mushaf state.
 * Used for auto-saving page position on navigation.
 */
export function useUpdateMyMushafState() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (dto: {
      pageNumber: number;
      surahNumber?: number;
      ayahNumber?: number;
    }) => {
      const response = await api.patch("/mushaf/state", dto);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["mushaf", "state", "me"] });
    },
  });
}

/**
 * Update a student's Mushaf state (teacher access).
 */
export function useUpdateStudentMushafState() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      studentId,
      ...dto
    }: {
      studentId: string;
      pageNumber: number;
      surahNumber?: number;
      ayahNumber?: number;
    }) => {
      const response = await api.patch(`/mushaf/state/${studentId}`, dto);
      return response.data;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["mushaf", "state", variables.studentId],
      });
    },
  });
}

// ── Backend: Mistake Hooks ────────────────────────────────────────

interface RecitationMistake {
  id: string;
  recitationId: string | null;
  studentId: string;
  wordLocation: string;
  pageNumber: number;
  surahNumber: number;
  ayahNumber: number;
  wordPosition: number;
  mistakeType: MistakeType;
  notes: string | null;
  createdAt: string;
}

/**
 * Get mistakes for a student, optionally filtered by page number.
 *
 * @param latestOnly - when true (and a page is given) only the most recent
 *   recitation attempt's mistakes are returned. Used by the Mushaf overlay so
 *   re-reciting a page shows the latest attempt rather than every attempt
 *   merged together.
 */
export function useStudentMistakes(
  studentId: string,
  pageNumber?: number,
  latestOnly?: boolean,
) {
  return useQuery<RecitationMistake[]>({
    queryKey: [
      "mushaf",
      "mistakes",
      studentId,
      pageNumber ?? "all",
      latestOnly ? "latest" : "all-attempts",
    ],
    queryFn: async () => {
      const params: Record<string, number | boolean> = {};
      if (pageNumber) params.pageNumber = pageNumber;
      if (latestOnly && pageNumber) params.latestOnly = true;

      const response = await api.get(`/mushaf/mistakes/${studentId}`, {
        params,
      });
      return response.data;
    },
    enabled: !!studentId,
    staleTime: 2 * 60 * 1000, // 2 minutes
  });
}

/**
 * A single recitation attempt on a page.
 */
export interface PageRecitationAttempt {
  recitationId: string | null;
  recitedAt: string;
  mistakeCount: number;
  /** "NEW_LESSON" | "REVIEW" | null (legacy). */
  type: string | null;
  /** RecitationQuality string | null (legacy). */
  quality: string | null;
  mistakes: RecitationMistake[];
}

/**
 * Get the recitation history (all attempts, newest first) for a page.
 */
export function usePageRecitationHistory(
  studentId: string,
  pageNumber: number,
  enabled = true,
) {
  return useQuery<PageRecitationAttempt[]>({
    queryKey: ["mushaf", "history", studentId, pageNumber],
    queryFn: async () => {
      const response = await api.get(`/mushaf/history/${studentId}`, {
        params: { pageNumber },
      });
      return response.data;
    },
    enabled: enabled && !!studentId && pageNumber >= 1 && pageNumber <= 604,
    staleTime: 60 * 1000,
  });
}

/**
 * Bulk-create word-level mistakes (teacher assessor).
 */
export function useBulkCreateMistakes() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (dto: {
      recitationId?: string;
      studentId: string;
      mistakes: RecitationMistakeDto[];
    }) => {
      const response = await api.post("/mushaf/mistakes/bulk", dto);
      return response.data;
    },
    onSuccess: (_, variables) => {
      // Invalidate all mistake queries for this student
      queryClient.invalidateQueries({
        queryKey: ["mushaf", "mistakes", variables.studentId],
      });
      // Many mistakes lower a page's stability: the due review and the map change
      queryClient.invalidateQueries({ queryKey: [PLANS_KEY] });
    },
  });
}

/**
 * A single assessed page: its quality, type and the mistakes marked on it.
 */
export interface AssessPagePayload {
  pageNumber: number;
  quality: RecitationQuality;
  type: RecitationType;
  mistakes: {
    wordLocation: string;
    surahNumber: number;
    ayahNumber: number;
    wordPosition: number;
    mistakeType: MistakeType;
    notes?: string;
  }[];
}

interface AssessMushafResponse {
  recitations: unknown[];
  totalPointsAwarded: number;
  pageCount: number;
}

/** Plain text order, the same in every browser and language (unlike localeCompare) */
const byText = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Record a full Mushaf assessment in one call: creates a recitation per page
 * (awarding points / XP / achievements) AND saves the linked word-level
 * mistakes. This is what makes recording from the Mushaf produce the same
 * student achievement (إنجاز) and points as the recitation tab.
 */
export function useRecordMushafAssessment() {
  const queryClient = useQueryClient();

  return useMutation({
    // (offline, a press fails at once with a message, rather than waiting to go out later on its own)
    ...SEND_EVEN_OFFLINE,
    mutationFn: async (dto: {
      studentId: string;
      sessionId: string;
      pages: AssessPagePayload[];
    }) => {
      // (in a fixed order, so the same assessment marked again in another order is the same save)
      const body = {
        ...dto,
        pages: [...dto.pages]
          .sort((a, b) => a.pageNumber - b.pageNumber)
          .map((page) => ({
            ...page,
            mistakes: [...page.mistakes].sort(
              (a, b) => byText(a.wordLocation, b.wordLocation) || byText(a.mistakeType, b.mistakeType) || a.wordPosition - b.wordPosition,
            ),
          })),
      };
      return sendOnce("assessment", body, (config) => api.post<AssessMushafResponse>("/progress/recitations/assess", body, config));
    },
    // Read again either way: an assessment that wasn't confirmed is checked in the student's record
    onSettled: (_data, _error, variables) => {
      // Mistakes changed → refresh the highlight overlays.
      queryClient.invalidateQueries({
        queryKey: ["mushaf", "mistakes", variables.studentId],
      });
      // Page history changed → refresh the attempts panel.
      queryClient.invalidateQueries({
        queryKey: ["mushaf", "history", variables.studentId],
      });
      // A new lesson or review changes what the plan asks for next.
      queryClient.invalidateQueries({ queryKey: [PLANS_KEY] });
      // Recitations / points / profile changed → refresh student-facing data.
      queryClient.invalidateQueries({
        queryKey: ["student", "profile", variables.studentId],
      });
      queryClient.invalidateQueries({ queryKey: ["student", variables.studentId] });
      queryClient.invalidateQueries({ queryKey: ["session"] });
      queryClient.invalidateQueries({ queryKey: ["recitations"] });
    },
  });
}

/**
 * Delete a single mistake.
 */
export function useDeleteMistake() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (mistakeId: string) => {
      const response = await api.delete(`/mushaf/mistakes/${mistakeId}`);
      return response.data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["mushaf", "mistakes"],
      });
      // A page's stability can rise again: the due review and the map change
      queryClient.invalidateQueries({ queryKey: [PLANS_KEY] });
    },
  });
}

// ── Utility: Pre-fetcher ──────────────────────────────────────────

/**
 * Effect helper: Pre-fetch adjacent pages when current page changes.
 * Call this inside useEffect with the current page number.
 */
export function triggerPrefetch(currentPage: number): void {
  prefetchAdjacentPages(currentPage);
}
