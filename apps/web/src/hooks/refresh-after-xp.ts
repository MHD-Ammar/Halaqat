import type { QueryClient } from "@tanstack/react-query";

import { achievementKeys } from "@/hooks/use-student-achievements";

/**
 * Refreshes what a change to the student's XP can change on screen: the level
 * and balance, the gifts and badges a new level brings, quests that depend on
 * the level, the league (title, frame), what the store marks as affordable,
 * and the circle's live feed.
 * Every action that earns or spends XP calls it after it succeeds.
 */
export function refreshAfterXp(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: ["student-portal-dashboard"] });
  void queryClient.invalidateQueries({ queryKey: ["user", "profile"] });
  void queryClient.invalidateQueries({ queryKey: ["student-milestones"] });
  void queryClient.invalidateQueries({ queryKey: achievementKeys.all });
  // (the quest keys' root, written here so this file and the quest hooks don't import each other)
  void queryClient.invalidateQueries({ queryKey: ["student-quests"] });
  void queryClient.invalidateQueries({ queryKey: ["student-leaderboard"] });
  void queryClient.invalidateQueries({ queryKey: ["student-store-items"] });
  // The circle's live feed says what the student just reached
  void queryClient.invalidateQueries({ queryKey: ["student-portal", "live-feed"] });
}
