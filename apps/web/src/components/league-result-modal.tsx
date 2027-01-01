"use client";

import { ArrowUp, Minus, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { CelebrationDialog } from "@/components/gamification/celebration-dialog";
import { type LastWeekLeagueResultResponse } from "@/hooks/use-student-portal";
import { cn, localizedText } from "@/lib/utils";

interface LeagueResultModalProps {
  isOpen: boolean;
  resultData: LastWeekLeagueResultResponse | null;
  onClose: () => void;
}

/**
 * Last week's league result, shown once. The league has no bottom any more,
 * so a student either moved up or kept their place.
 */
export function LeagueResultModal({ isOpen, resultData, onClose }: LeagueResultModalProps) {
  const t = useTranslations("StudentPortal");
  const locale = useLocale();

  if (!resultData) return null;
  // (a new season starts everyone again, so a promotion isn't celebrated as a move up)
  const isPromoted = resultData.result === "promoted" && !resultData.newSeason;
  const tier = localizedText(locale, resultData.toTier.name, resultData.toTier.nameAr);

  return (
    <CelebrationDialog
      open={isOpen}
      onAction={onClose}
      actionLabel={t("continueJourney")}
      confetti={isPromoted ? 300 : 0}
      sound="leagueResult"
      emblem={resultData.toTier.icon}
      title={
        resultData.newSeason
          ? t("leagueResultNewSeasonTitle", { tier })
          : isPromoted
            ? t("leagueResultPromotedTitle", { tier })
            : t("leagueResultStayedTitle", { tier })
      }
      description={
        resultData.newSeason ? t("leagueResultNewSeasonDesc") : isPromoted ? t("leagueResultPromotedDesc") : t("leagueResultStayedDesc")
      }
      className={cn("border-2", isPromoted ? "border-success/40" : "border-attention/40")}
    >
        <div className="w-full overflow-hidden rounded-2xl border bg-muted/40">
          <div className="flex items-center justify-around p-4">
            <div className="flex flex-col items-center gap-1">
              <span className="text-2xl opacity-50 grayscale" aria-hidden>
                {resultData.fromTier.icon}
              </span>
              <span className="text-xs text-muted-foreground">
                {localizedText(locale, resultData.fromTier.name, resultData.fromTier.nameAr)}
              </span>
            </div>
            {resultData.newSeason ? (
              <RotateCcw className="h-6 w-6 text-primary" aria-hidden />
            ) : isPromoted ? (
              <ArrowUp className="h-6 w-6 text-success" aria-hidden />
            ) : (
              <Minus className="h-6 w-6 text-attention" aria-hidden />
            )}
            <div className="flex flex-col items-center gap-1">
              <span className="text-3xl" aria-hidden>
                {resultData.toTier.icon}
              </span>
              <span className="text-xs font-semibold">{tier}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 divide-x divide-border border-t p-3 rtl:divide-x-reverse">
            <div>
              <p className="text-xs text-muted-foreground">{t("rank")}</p>
              <p className="text-xl font-bold tabular-nums" dir="ltr">
                {resultData.finalRank ?? "-"}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">{t("leagueWeekPoints")}</p>
              <p className="text-xl font-bold tabular-nums text-primary" dir="ltr">
                {resultData.weeklyXp}
              </p>
            </div>
          </div>
        </div>

    </CelebrationDialog>
  );
}
