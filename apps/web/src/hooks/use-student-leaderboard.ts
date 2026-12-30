"use client";

/**
 * The weekly league, the only ranking a student sees: the first three and
 * their own place, never the bottom of the table.
 */

import { useQuery } from "@tanstack/react-query";

import { api } from "@/lib/api";

export interface LeaderboardEntry {
  rank: number;
  id: string;
  name: string;
  currentLevel: number;
  activeTitle: string | null;
  activeAvatarFrame: string | null;
  /** This week's league points */
  weeklyXp: number;
  /** Among the places that move up a league this week */
  promotionZone: boolean;
}

export interface LeagueLeaderboardResponse {
  leagueName: string;
  leagueNameAr: string;
  leagueIcon: string;
  leagueRank: number;
  top: LeaderboardEntry[];
  /** The student's own place, or null without points this week */
  me: LeaderboardEntry | null;
  /** How many places move up a league at the end of the week (0 in the top league) */
  promotionCount: number;
}

export function useLeagueLeaderboard() {
  return useQuery({
    queryKey: ["student-leaderboard", "league"],
    queryFn: async () => (await api.get<LeagueLeaderboardResponse>("/student-portal/leaderboard/league")).data,
    staleTime: 2 * 60 * 1000,
  });
}
