/**
 * Student Portal – Home
 *
 * Answers "what do I do today, and how far am I?" with three cards at most
 * (docs/DESIGN.md): today's wird with this week's commitment, the stability
 * map, and the circle's goal. Everything else is on "My achievements".
 */

"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { CircleGoalCard } from "@/components/circle-challenge/circle-goal-card";
import { TodayCard } from "@/components/commitment/today-card";
import { LeagueResultModal } from "@/components/league-result-modal";
import { MyMemoryMap } from "@/components/memory/memory-map";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import {
  useStudentDashboard,
  useLastWeekLeagueResult,
  useMarkLastWeekLeagueResultSeen,
  useMarkRecitationRewardSeen,
} from "@/hooks/use-student-portal";
import { useUserProfile } from "@/hooks/use-user-profile";

import { PushPermissionPrompt } from "./_components/PushPermissionPrompt";
import { RecitationRewardModal } from "./_components/RecitationRewardModal";

export default function StudentPortalPage() {
  const t = useTranslations("StudentPortal");
  const { data: profile } = useUserProfile();
  const firstName = ((profile as { name?: string } | undefined)?.name ?? "").trim().split(/\s+/)[0] ?? "";

  const { data: dashboardData } = useStudentDashboard();
  const { data: lastWeekLeagueResult } = useLastWeekLeagueResult();
  const markLastWeekLeagueResultSeen = useMarkLastWeekLeagueResultSeen();
  const markRecitationRewardSeen = useMarkRecitationRewardSeen();

  const [leagueResultModalOpen, setLeagueResultModalOpen] = useState(false);
  const [recitationModalOpen, setRecitationModalOpen] = useState(false);
  const [recitationReward, setRecitationReward] = useState<{ id: string; xpAwarded: number; quality: string; surahName: string } | null>(null);

  useEffect(() => {
    if (lastWeekLeagueResult) setLeagueResultModalOpen(true);
  }, [lastWeekLeagueResult]);

  // The teacher's grade on a recitation the student hasn't seen yet
  useEffect(() => {
    if (dashboardData?.hasUnseenRecitationReward && dashboardData.unseenRecitationReward && !recitationModalOpen) {
      setRecitationReward(dashboardData.unseenRecitationReward);
      setRecitationModalOpen(true);
    }
  }, [dashboardData, recitationModalOpen]);

  return (
    <div className="space-y-4 pb-4">
      <InstallAppCard />
      <PushPermissionPrompt />

      <h1 className="text-2xl font-bold">{firstName ? t("hello", { name: firstName }) : t("helloNoName")}</h1>

      <TodayCard />
      <MyMemoryMap />
      <CircleGoalCard />

      {recitationReward && (
        <RecitationRewardModal
          isOpen={recitationModalOpen}
          xpAwarded={recitationReward.xpAwarded}
          quality={recitationReward.quality}
          surahName={recitationReward.surahName}
          onClose={() => {
            setRecitationModalOpen(false);
            markRecitationRewardSeen.mutate(recitationReward.id);
          }}
        />
      )}

      <LeagueResultModal
        isOpen={leagueResultModalOpen}
        resultData={lastWeekLeagueResult ?? null}
        onClose={() => {
          setLeagueResultModalOpen(false);
          if (lastWeekLeagueResult) markLastWeekLeagueResultSeen.mutate();
        }}
      />
    </div>
  );
}
