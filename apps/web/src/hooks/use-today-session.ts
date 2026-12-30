"use client";

/**
 * useTodaySession Hook
 *
 * Fetches today's session for a circle with attendance data.
 * Uses smart initialization from the backend.
 */

import { AttendanceStatus } from "@halaqat/types";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

import { api } from "@/lib/api";

/**
 * Types for session data
 */
interface Student {
  id: string;
  name: string;
  phone: string | null;
  /** The login username, which the student's card QR code carries */
  username?: string | null;
}

interface Attendance {
  id: string;
  status: AttendanceStatus;
  /** When the teacher first saved this row (null until then) */
  recordedAt: string | null;
  studentId: string;
  student: Student;
}

interface Circle {
  id: string;
  name: string;
}

interface Recitation {
  id: string;
  pageNumber: number;
  studentId: string;
  mistakesCount: number;
}

interface PointTransaction {
  id: string;
  amount: number;
  studentId: string;
}

interface Session {
  id: string;
  date: string;
  status: "OPEN" | "CLOSED";
  notes: string | null;
  circleId: string;
  circle: Circle;
  attendances: Attendance[];
  recitations: Recitation[];
  pointTransactions: PointTransaction[];
}

interface AttendanceUpdate {
  studentId: string;
  status: AttendanceStatus;
}

interface BulkAttendanceDto {
  updates: AttendanceUpdate[];
  /** Students the screen showed, confirmed as they stand */
  confirmed?: string[];
}

/**
 * Fetch today's session for a circle
 */
export function useTodaySession(circleId: string | undefined) {
  return useQuery({
    queryKey: ["session", "today", circleId],
    queryFn: async () => {
      if (!circleId || circleId === "undefined") {
        throw new Error("Invalid circle ID");
      }
      const response = await api.get<Session | null>(
        `/sessions/today?circleId=${circleId}`,
      );
      // Backend returns empty string or null if not found
      if (!response.data) return null;
      return response.data;
    },
    enabled: !!circleId && circleId !== "undefined",
    retry: false,
  });
}

/**
 * Start a new session for today
 */
export function useStartSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (circleId: string) => {
      const response = await api.post<Session>(
        `/sessions/today?circleId=${circleId}`,
      );
      return response.data;
    },
    onSuccess: (data, circleId) => {
      queryClient.setQueryData(["session", "today", circleId], data);
    },
  });
}

/**
 * Update attendance records in bulk
 */
export function useUpdateAttendance(sessionId: string | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    /** The changes, and the students whose rows the screen showed as they stand (confirmed) */
    mutationFn: async ({ updates, confirmed = [] }: { updates: AttendanceUpdate[]; confirmed?: string[] }) => {
      if (!sessionId || sessionId === "undefined") {
        throw new Error("Invalid session ID");
      }
      const response = await api.patch<Session>(
        `/sessions/${sessionId}/attendance`,
        {
          updates: updates.filter(
            (u) => u.studentId && u.studentId !== "undefined",
          ),
          confirmed,
        } as BulkAttendanceDto,
      );
      return response.data;
    },
    onSuccess: (data) => {
      // Update the cache with new data
      queryClient.setQueryData(["session", "today", data.circleId], data);
      // The saved register may be the one the forgotten-day card asks about
      // (the page stayed open past midnight)
      void queryClient.invalidateQueries({ queryKey: ["session", "previous-unsaved", data.circleId] });
    },
  });
}

/**
 * Get session history for a circle
 */
export function useSessionHistory(circleId: string | undefined, limit = 30) {
  return useQuery({
    queryKey: ["sessions", "history", circleId, limit],
    queryFn: async () => {
      if (!circleId || circleId === "undefined") {
        throw new Error("Invalid circle ID");
      }
      const response = await api.get<Session[]>(
        `/sessions/history?circleId=${circleId}&limit=${limit}`,
      );
      return response.data;
    },
    enabled: !!circleId && circleId !== "undefined",
  });
}

/** The circle's last register before today that the teacher didn't confirm */
export interface PreviousUnsaved {
  id: string;
  /** The register's day, YYYY-MM-DD */
  date: string;
  /** The students whose rows nobody saved that day */
  students: { id: string; name: string; recited: boolean }[];
}

/** The latest register of the past week with rows nobody saved, leaving out `skip`, or null */
export function usePreviousUnsaved(circleId: string | undefined, skip: readonly string[], enabled = true) {
  return useQuery({
    queryKey: ["session", "previous-unsaved", circleId, skip],
    queryFn: async () => {
      const params = new URLSearchParams({ circleId: circleId! });
      if (skip.length > 0) params.set("skip", skip.join(","));
      const response = await api.get<PreviousUnsaved | "">(`/sessions/previous-unsaved?${params}`);
      return response.data || null;
    },
    enabled: !!circleId && enabled,
  });
}

/**
 * Saves that day: the students the teacher marked (absent, late, excused) with
 * that status, the others as they stand (present, unless another device saved
 * them otherwise)
 */
export function useSavePreviousDay(circleId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ previous, marks }: { previous: PreviousUnsaved; marks: ReadonlyMap<string, AttendanceStatus> }) => {
      await api.patch(`/sessions/${previous.id}/attendance`, {
        updates: previous.students
          .filter((s) => marks.has(s.id))
          .map((s) => ({ studentId: s.id, status: marks.get(s.id)! })),
        confirmed: previous.students.filter((s) => !marks.has(s.id)).map((s) => s.id),
      } as BulkAttendanceDto);
    },
    onSuccess: (_data, { previous }) => {
      // The day is saved: the card goes at once, not after the refetch
      queryClient.setQueriesData<PreviousUnsaved | null>({ queryKey: ["session", "previous-unsaved", circleId] }, (cached) =>
        cached?.id === previous.id ? null : cached,
      );
      // The register on screen may be that same day, if the page stayed open past midnight
      void queryClient.invalidateQueries({ queryKey: ["session", "today", circleId] });
      // The card may now ask about an earlier forgotten day
      void queryClient.invalidateQueries({ queryKey: ["session", "previous-unsaved", circleId] });
      // The circle's history shows that day saved (badges are checked in the
      // background and show on the next load)
      void queryClient.invalidateQueries({ queryKey: ["sessions", "history", circleId] });
    },
  });
}
