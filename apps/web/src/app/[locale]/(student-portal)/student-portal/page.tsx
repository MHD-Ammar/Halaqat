/**
 * Student Portal – Home
 *
 * Answers "what do I do today, and how far am I?" with three cards at most
 * (docs/DESIGN.md): today's wird with this week's commitment, the stability
 * map, and the circle's goal. Everything else is on "My achievements".
 */

"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { CircleGoalCard } from "@/components/circle-challenge/circle-goal-card";
import { TodayCard } from "@/components/commitment/today-card";
import { useRewardWindows } from "@/components/gamification/reward-windows";
import { LeagueResultModal } from "@/components/league-result-modal";
import { MyMemoryMap } from "@/components/memory/memory-map";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { SeasonStrip } from "@/components/seasons/season-strip";
import {
  useStudentDashboard,
  useLastWeekLeagueResult,
  useMarkLastWeekLeagueResultSeen,
  useMarkRecitationRewardSeen,
} from "@/hooks/use-student-portal";
import { useUserProfile } from "@/hooks/use-user-profile";

import { RecitationRewardModal } from "./_components/RecitationRewardModal";

export default function StudentPortalPage() {
  const t = useTranslations("StudentPortal");
  const { data: profile } = useUserProfile();
  const firstName = ((profile as { name?: string } | undefined)?.name ?? "").trim().split(/\s+/)[0] ?? "";

  const { data: dashboardData } = useStudentDashboard();
  const { data: lastWeekLeagueResult } = useLastWeekLeagueResult();
  // (awaited answers: they count after leaving the page too)
  const { mutateAsync: markLeagueResultSeen } = useMarkLastWeekLeagueResultSeen();
  const { mutateAsync: markRecitationRewardSeen } = useMarkRecitationRewardSeen();

  const { showWindow, forgetKey } = useRewardWindows();

  // Last week's league result, shown once and saved as seen when closed (a
  // "seen" that can't be saved lets it show again when that data changes or
  // this page opens again)
  useEffect(() => {
    if (!lastWeekLeagueResult) return;
    const key = `league:${lastWeekLeagueResult.weekStart}`;
    showWindow((close) => <LeagueResultModal isOpen resultData={lastWeekLeagueResult} onClose={close} />, {
      key,
      onClosed: () => void markLeagueResultSeen().catch(() => forgetKey(key)),
    });
  }, [lastWeekLeagueResult, showWindow, forgetKey, markLeagueResultSeen]);

  // The teacher's grade on a recitation the student hasn't seen yet, the same
  // way (the oldest first: the later ones follow once it is saved as seen)
  useEffect(() => {
    const reward = dashboardData?.hasUnseenRecitationReward ? dashboardData.unseenRecitationReward : null;
    if (!reward) return;
    const key = `recitation:${reward.id}`;
    showWindow(
      (close) => (
        <RecitationRewardModal
          isOpen
          xpAwarded={reward.xpAwarded}
          quality={reward.quality}
          surahName={reward.surahName}
          onClose={close}
        />
      ),
      { key, onClosed: () => void markRecitationRewardSeen(reward.id).catch(() => forgetKey(key)) },
    );
  }, [dashboardData, showWindow, forgetKey, markRecitationRewardSeen]);

  return (
    <div className="space-y-4 pb-4">
      <InstallAppCard />

      <h1 className="text-2xl font-bold">{firstName ? t("hello", { name: firstName }) : t("helloNoName")}</h1>

      <SeasonStrip />
      <TodayCard />
      <MyMemoryMap />
      <CircleGoalCard />

    </div>
  );
}
