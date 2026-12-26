"use client";

/**
 * Today's lesson and review from a student's memorization plan, as two short
 * lines (or a note when there is no plan, or the plan is done).
 */

import { BookOpen, RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import type { PlanToday } from "@/hooks/use-memorization-plan";
import { findSurahForPage, useSurahsWithPages } from "@/hooks/use-surahs-with-pages";
import { cn, localizedText, surahTitle } from "@/lib/utils";

import { pagesText } from "./plan-format";

interface PlanLinesProps {
  today: PlanToday | undefined;
  /** Smaller text, for a list row */
  compact?: boolean;
  /** Say so when there is no plan (off in a list, where it would repeat on every row) */
  showEmpty?: boolean;
  className?: string;
}

export function PlanLines({ today, compact, showEmpty = true, className }: PlanLinesProps) {
  const t = useTranslations("Plan");
  const locale = useLocale();
  const { data: surahs } = useSurahsWithPages();

  if (!today?.plan) {
    return showEmpty ? <p className={cn("text-muted-foreground", compact ? "text-xs" : "text-sm", className)}>{t("none")}</p> : null;
  }

  const lesson = today.nextLesson;
  const firstSurah = lesson?.pages[0] ? findSurahForPage(surahs, lesson.pages[0]) : undefined;
  const surahName = firstSurah
    ? locale === "ar"
      ? surahTitle(firstSurah.nameArabic)
      : localizedText(locale, firstSurah.nameEnglish, firstSurah.nameArabic)
    : null;

  return (
    <div className={cn("space-y-0.5", compact ? "text-xs" : "text-sm", className)}>
      <p className="flex items-center gap-1.5">
        <BookOpen className={cn("shrink-0 text-emerald-600", compact ? "h-3 w-3" : "h-4 w-4")} />
        {lesson?.done ? (
          <span className="text-emerald-700 dark:text-emerald-400 font-medium">{t("done")}</span>
        ) : (
          <span>
            <span className="text-muted-foreground">{t("lesson")}: </span>
            {lesson?.half
              ? t(lesson.half === "first" ? "firstHalf" : "secondHalf", { page: lesson.pages[0] ?? "" })
              : t("pages", { pages: pagesText(lesson?.pages ?? [], locale) })}
            {surahName && <span className="text-muted-foreground"> ({surahName})</span>}
          </span>
        )}
      </p>
      {!today.studyDay && <p className="text-muted-foreground">{t("restDay")}</p>}
      {today.dueReview.length > 0 && (
        <p className="flex items-center gap-1.5">
          <RotateCcw className={cn("shrink-0 text-sky-600", compact ? "h-3 w-3" : "h-4 w-4")} />
          <span>
            <span className="text-muted-foreground">{t("review")}: </span>
            {t("pages", { pages: pagesText(today.dueReview, locale) })}
          </span>
        </p>
      )}
    </div>
  );
}
