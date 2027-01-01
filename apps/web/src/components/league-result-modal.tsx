"use client";

import { ArrowUp, Minus, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import Confetti from "react-confetti";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { type LastWeekLeagueResultResponse } from "@/hooks/use-student-portal";
import { soundManager } from "@/lib/sounds";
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
  const [windowSize, setWindowSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const update = () => setWindowSize({ width: window.innerWidth, height: window.innerHeight });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    if (isOpen) void soundManager.play("leagueResult");
  }, [isOpen]);

  if (!resultData) return null;
  // (a new season starts everyone again, so a promotion isn't celebrated as a move up)
  const isPromoted = resultData.result === "promoted" && !resultData.newSeason;
  const tier = localizedText(locale, resultData.toTier.name, resultData.toTier.nameAr);

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      {isOpen && isPromoted && (
        <div className="pointer-events-none fixed inset-0 z-[60]">
          <Confetti width={windowSize.width} height={windowSize.height} recycle={false} numberOfPieces={300} gravity={0.15} />
        </div>
      )}
      <DialogContent
        className={cn(
          "max-w-sm rounded-3xl border-2 text-center",
          isPromoted ? "border-success/40" : "border-attention/40",
        )}
      >
        <div className="mx-auto flex h-24 w-24 items-center justify-center text-6xl" aria-hidden>
          {resultData.toTier.icon}
        </div>
        <DialogTitle className="text-2xl font-bold leading-tight">
          {resultData.newSeason
            ? t("leagueResultNewSeasonTitle", { tier })
            : isPromoted ? t("leagueResultPromotedTitle", { tier }) : t("leagueResultStayedTitle", { tier })}
        </DialogTitle>
        <DialogDescription className="text-base">
          {resultData.newSeason ? t("leagueResultNewSeasonDesc") : isPromoted ? t("leagueResultPromotedDesc") : t("leagueResultStayedDesc")}
        </DialogDescription>

        <div className="mt-2 overflow-hidden rounded-2xl border bg-muted/40">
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

        <Button onClick={onClose} size="lg" className="mt-2 h-12 w-full rounded-2xl text-lg font-bold">
          {t("continueJourney")}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
