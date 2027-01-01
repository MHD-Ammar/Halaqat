"use client";

/**
 * The top of "My achievements": the chosen frame and title, the level (from
 * everything earned), the store balance, comebacks, gifts, recent recitations and the circle's news.
 * These left the home page, which keeps three cards (docs/DESIGN.md).
 */

import { Coins, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";

import { CircleBadges } from "@/components/circle-challenge/circle-badges";
import { SeasonArchive } from "@/components/seasons/season-archive";
import { SeasonCard } from "@/components/seasons/season-card";
import { ErrorState } from "@/components/shared/error-state";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudentDashboard } from "@/hooks/use-student-portal";
import { useUserProfile } from "@/hooks/use-user-profile";
import { useMyWeek } from "@/hooks/use-week";
import { Link } from "@/i18n/routing";

import { CircleLiveFeed } from "./CircleLiveFeed";
import { EventBanner } from "./EventBanner";
import { LevelGifts } from "./LevelGifts";
import { RecentRecitations } from "./RecentRecitations";
import { StudentAvatarCard } from "./StudentAvatarCard";
import { XpProgressBar } from "./XpProgressBar";

export function MyProgress() {
  const t = useTranslations("StudentPortal");
  const tWeek = useTranslations("Week");
  const { data: dashboard, isLoading, isError, refetch, isFetching } = useStudentDashboard();
  const { data: week } = useMyWeek();
  const { data: profile } = useUserProfile();

  if (isLoading) return <Skeleton className="h-64 w-full rounded-3xl" />;
  if (!dashboard) {
    return isError ? <ErrorState className="rounded-3xl" onRetry={() => void refetch()} retrying={isFetching} /> : null;
  }

  return (
    <div className="space-y-6">
      {dashboard.activeEvent && <EventBanner event={dashboard.activeEvent} />}
      <SeasonCard />

      {/* The chosen frame and title: how the student shows themselves */}
      <div className="flex justify-center">
        <StudentAvatarCard
          name={(profile as { name?: string } | undefined)?.name ?? ""}
          level={dashboard.currentLevel}
          activeTitle={dashboard.activeTitle}
          activeAvatarFrame={dashboard.activeAvatarFrame}
        />
      </div>

      <XpProgressBar
        earnedXp={dashboard.earnedXp}
        currentLevel={dashboard.currentLevel}
        currentLevelXp={dashboard.currentLevelXp}
        nextLevelXp={dashboard.nextLevelXp}
        xpProgress={dashboard.xpProgress}
        xpToNextLevel={dashboard.xpToNextLevel}
      />

      <div className="grid grid-cols-2 gap-4">
        <Link href="/student-portal/store">
          <Card className="h-full rounded-3xl transition-colors hover:border-primary">
            <CardContent className="flex flex-col items-center gap-2 p-4 text-center">
              <Coins className="h-6 w-6 text-attention" />
              <p className="text-2xl font-bold tabular-nums">{dashboard.totalXp}</p>
              <p className="text-sm text-muted-foreground">{t("storeBalance")}</p>
            </CardContent>
          </Card>
        </Link>
        <Card className="h-full rounded-3xl">
          <CardContent className="flex flex-col items-center gap-2 p-4 text-center">
            <RotateCcw className="h-6 w-6 text-success" />
            <p className="text-2xl font-bold tabular-nums">{week?.comebacks ?? 0}</p>
            <p className="text-sm text-muted-foreground">{tWeek("comebacks")}</p>
            <p className="text-xs text-muted-foreground">{tWeek("comebacksHint")}</p>
          </CardContent>
        </Card>
      </div>

      <CircleBadges />
      <SeasonArchive />
      <LevelGifts />
      <RecentRecitations recitations={dashboard.recentRecitations} />
      <CircleLiveFeed />
    </div>
  );
}
