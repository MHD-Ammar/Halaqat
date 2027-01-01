"use client";

/**
 * One line on the student's home for the season (ADR 0003), under the
 * greeting and not a card, so the home keeps its three cards: the week of the
 * season running, the ending of the one that just finished, or the next one
 * when it's near. A tap opens the achievements page, where the season is in full.
 */

import { SEASON } from "@halaqat/types";
import { ChevronLeft, Flag } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { useMySeasons } from "@/hooks/use-seasons";
import { Link } from "@/i18n/routing";
import { formatDate } from "@/lib/utils";

import { nearNextSeason } from "./season-card";

export function SeasonStrip() {
  const t = useTranslations("Seasons");
  const locale = useLocale();
  const { data } = useMySeasons();
  if (!data) return null;
  const next = nearNextSeason(data);
  // (the season running comes first: a new one starting right after another shows from its first day)
  const text = data.current
    ? t("stripRunning", { name: data.current.name, week: data.current.week, weeks: SEASON.weeks })
    : data.ending
      ? t("stripEnded", { name: data.ending.name })
      : next
        ? t("stripNext", { name: next.name, date: formatDate(locale, next.startsOn, { weekday: "long", day: "numeric", month: "long" }) })
        : null;
  if (!text) return null;

  return (
    <Link
      href="/student-portal/achievements"
      className="flex items-center gap-2 rounded-2xl bg-primary/10 px-4 py-3 text-sm font-semibold text-primary"
    >
      <Flag className="h-4 w-4 shrink-0" />
      <span className="flex-1">{text}</span>
      <ChevronLeft className="h-4 w-4 shrink-0 ltr:rotate-180" aria-hidden />
    </Link>
  );
}
