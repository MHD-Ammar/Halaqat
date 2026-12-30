"use client";

/**
 * The weekly league: the first three and the student's own place, never the
 * bottom of the table (reference study, rule 4). It is the only ranking.
 */

import { Info } from "lucide-react";
import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useLeagueLeaderboard } from "@/hooks/use-student-leaderboard";

import { LeaderboardPodium } from "./_components/LeaderboardPodium";
import { LeaderboardRow } from "./_components/LeaderboardRow";
import { LeagueBadge } from "./_components/LeagueBadge";

export default function StudentLeaderboardPage() {
  const t = useTranslations("StudentPortal");
  const tCommon = useTranslations("Common");
  const { data, isLoading, isError, refetch } = useLeagueLeaderboard();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 pb-4">
      <div>
        <h1 className="pb-2 text-3xl font-black text-primary">{t("leaderboard")}</h1>
        <p className="font-medium text-muted-foreground">{t("leaderboardDesc")}</p>
      </div>

      {isLoading ? (
        <div className="space-y-6" aria-label={t("loadingHeroes")}>
          <Skeleton className="mx-auto h-36 w-full max-w-md rounded-2xl" />
          <Skeleton className="mx-auto h-44 w-full max-w-sm rounded-2xl" />
          <Skeleton className="h-20 w-full rounded-2xl" />
        </div>
      ) : isError || !data ? (
        <Notice message={t("leagueLoadError")}>
          <Button variant="outline" className="mt-4 h-11" onClick={() => void refetch()}>
            {tCommon("retry")}
          </Button>
        </Notice>
      ) : (
        <div className="space-y-6">
          <LeagueBadge leagueName={data.leagueName} leagueNameAr={data.leagueNameAr} leagueIcon={data.leagueIcon} />
          {data.promotionCount > 0 && (
            <p className="text-center text-sm font-semibold text-success">
              {t("promotionNote", { count: data.promotionCount })}
            </p>
          )}
          {data.top.length > 0 && <LeaderboardPodium topStudents={data.top} currentUserId={data.me?.id} />}
          {!data.me ? (
            <p className="rounded-2xl bg-muted p-4 text-center text-sm font-medium text-muted-foreground">{t("noPointsYet")}</p>
          ) : (
            data.me.rank > data.top.length && (
              <div className="space-y-2">
                <p className="text-sm font-semibold text-muted-foreground">{t("yourPlace")}</p>
                <LeaderboardRow student={data.me} />
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

function Notice({ message, children }: { message: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-muted-foreground/30 bg-muted/20 px-4 py-20 text-center">
      <Info className="mb-4 h-12 w-12 text-muted-foreground/50" />
      <p className="text-lg font-medium text-muted-foreground">{message}</p>
      {children}
    </div>
  );
}
