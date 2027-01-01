"use client";

/**
 * The season on the student's achievements page (ADR 0003): the ending of the
 * one that just finished, the one running with its week and the student's part
 * so far, or the next one when it's near. Nothing shows when there is none.
 */

import { SEASON, type SeasonView, type StudentSeasons } from "@halaqat/types";
import { Flag, Sparkles, Trophy } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useMySeasons } from "@/hooks/use-seasons";
import { addDays, formatDate } from "@/lib/utils";

import { SeasonTally } from "./season-tally";

/** How near the next season must be to show, in days */
const NEXT_SHOWS_WITHIN = 14;

/** The next season when nothing runs and it starts within two weeks */
export function nearNextSeason({ today, current, next }: StudentSeasons): SeasonView | null {
  return next && !current && next.startsOn <= addDays(today, NEXT_SHOWS_WITHIN) ? next : null;
}

export function SeasonCard() {
  const t = useTranslations("Seasons");
  const locale = useLocale();
  const { data } = useMySeasons();
  if (!data) return null;
  const { current, ending } = data;
  const dateText = (day: string) => formatDate(locale, day, { weekday: "long", day: "numeric", month: "long" });
  const nextNear = nearNextSeason(data);

  return (
    <>
      {ending && (
        <Card className="rounded-3xl border-attention/30">
          <CardContent className="space-y-3 p-4">
            <p className="flex items-center gap-2 text-lg font-bold">
              <Trophy className="h-5 w-5 text-attention" />
              {t("endedTitle", { name: ending.name })}
            </p>
            <p className="text-sm text-muted-foreground">{t("endedText")}</p>
            <SeasonTally tally={ending.mine} />
          </CardContent>
        </Card>
      )}
      {current && (
        <Card className="rounded-3xl border-primary/30">
          <CardContent className="space-y-3 p-4">
            <p className="flex items-center gap-2 text-lg font-bold">
              <Flag className="h-5 w-5 text-primary" />
              {current.name}
            </p>
            {current.story && <p className="text-sm">{current.story}</p>}
            <Progress value={(current.week / SEASON.weeks) * 100} className="h-3" />
            <p className="text-sm text-muted-foreground">
              {t("weekOf", { week: current.week, weeks: SEASON.weeks })}
              {" · "}
              {t("endsOnShort", { date: dateText(current.endsOn) })}
            </p>
            <p className="text-sm font-semibold">{t("soFar")}</p>
            <SeasonTally tally={current.mine} />
          </CardContent>
        </Card>
      )}
      {nextNear && (
        <Card className="rounded-3xl border-info/30">
          <CardContent className="flex items-start gap-2 p-4 text-sm">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-info" />
            <p>{t("nextOn", { name: nextNear.name, date: dateText(nextNear.startsOn) })}</p>
          </CardContent>
        </Card>
      )}
    </>
  );
}
