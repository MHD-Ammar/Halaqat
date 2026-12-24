"use client";

/**
 * useTeacherDashboard Hook
 *
 * Fetches comprehensive dashboard data for teacher with date range filtering.
 */

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

export interface AttendanceTrendItem {
  date: string;
  present: number;
  absent: number;
  late: number;
  total: number;
}

export interface TopStudent {
  studentId: string;
  studentName: string;
  totalPoints: number;
  totalPages: number;
  attendanceRate: number;
}

export interface RecentSession {
  id: string;
  date: string;
  presentCount: number;
  absentCount: number;
  recitationCount: number;
}

export interface TeacherDashboardData {
  totalStudents: number;
  totalSessions: number;
  averageAttendanceRate: number;
  totalRecitations: number;
  totalPagesRecited: number;
  totalPointsAwarded: number;
  attendanceTrend: AttendanceTrendItem[];
  topStudents: TopStudent[];
  recentSessions: RecentSession[];
}

interface TeacherDashboardResponse {
  message: string;
  data: TeacherDashboardData;
}

/**
 * Fetch teacher dashboard data for a date range, for one circle or (without
 * circleId) all of the teacher's circles. `ready` waits for the circle choice.
 */
export function useTeacherDashboard(from: string, to: string, circleId?: string, ready = true) {
  return useQuery({
    queryKey: ["analytics", "teacher-dashboard", from, to, circleId ?? "all"],
    queryFn: async () => {
      const response = await api.get<TeacherDashboardResponse>("/analytics/teacher-dashboard", {
        params: { from, to, ...(circleId ? { circleId } : {}) },
      });
      return response.data.data;
    },
    staleTime: 60 * 1000, // 1 minute
    enabled: ready && !!from && !!to,
    // Keep the last numbers on screen while another circle or range loads
    placeholderData: keepPreviousData,
  });
}
