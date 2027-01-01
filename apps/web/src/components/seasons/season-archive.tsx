"use client";

/** The seasons the student took part in, with what they did in each (ADR 0003) */

import { History } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { useMySeasons } from "@/hooks/use-seasons";
import { formatDate } from "@/lib/utils";

import { SeasonTally } from "./season-tally";

export function SeasonArchive() {
  const t = useTranslations("Seasons");
  const locale = useLocale();
  const { data } = useMySeasons();
  const archive = data?.archive ?? [];
  // A calm page: nothing until the student has a season behind them
  if (archive.length === 0) return null;
  const dateText = (day: string) => formatDate(locale, day, { day: "numeric", month: "short", year: "numeric" });

  return (
    <Card className="rounded-3xl">
      <CardContent className="space-y-3 p-4">
        <p className="flex items-center gap-2 text-lg font-bold">
          <History className="h-5 w-5 text-primary" />
          {t("archiveTitle")}
        </p>
        <ul className="space-y-3">
          {archive.map((season) => (
            <li key={season.id} className="space-y-2 rounded-2xl border p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold">{season.name}</span>
                <span className="text-xs text-muted-foreground">{t("dates", { start: dateText(season.startsOn), end: dateText(season.endsOn) })}</span>
              </div>
              <SeasonTally tally={season.mine} />
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
