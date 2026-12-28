"use client";

/**
 * The student's week at a glance: a ring that fills as the week's goal is
 * kept, the seven days from Saturday, and a word of welcome after a return.
 * No streak, nothing to lose: every Saturday starts fresh.
 */

import { Coffee } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import type { StudentWeek } from "@/hooks/use-week";
import { cn, formatDate } from "@/lib/utils";

const R = 26;
const CIRCUMFERENCE = 2 * Math.PI * R;

export function WeekProgress({ week }: { week: StudentWeek }) {
  const t = useTranslations("Week");
  const locale = useLocale();
  const restWeek = week.goal === 0 && week.days.some((d) => d.rest);
  const share = week.goal > 0 ? week.done / week.goal : 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 64 64" className="h-16 w-16 shrink-0 -rotate-90" aria-hidden>
          <circle cx="32" cy="32" r={R} className="fill-none stroke-muted" strokeWidth="7" />
          <circle
            cx="32"
            cy="32"
            r={R}
            className="fill-none stroke-success transition-all duration-700"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={CIRCUMFERENCE}
            strokeDashoffset={CIRCUMFERENCE * (1 - share)}
          />
        </svg>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{t("title")}</p>
          {restWeek ? (
            <p className="text-lg font-bold">{t("restWeek")}</p>
          ) : week.goal === 0 ? (
            <p className="text-base font-semibold">{t("noGoal")}</p>
          ) : (
            <p className="text-2xl font-bold">{t("count", { done: week.done, goal: week.goal })}</p>
          )}
          {week.cameBackThisWeek && <p className="text-sm font-semibold text-success">{t("cameBack")}</p>}
        </div>
      </div>

      <ol className="grid grid-cols-7 gap-1" aria-label={t("daysLabel")}>
        {week.days.map((d) => (
          <li key={d.date} className="flex flex-col items-center gap-1">
            <span className="text-xs text-muted-foreground">{formatDate(locale, d.date, { weekday: "short" })}</span>
            <span
              className={cn(
                "flex h-8 w-8 items-center justify-center rounded-full border text-xs",
                d.kept && "border-success bg-success text-success-foreground",
                !d.kept && d.rest && "border-info/40 bg-info/10 text-info",
                !d.kept && !d.rest && d.planned && "border-dashed border-muted-foreground/50",
                !d.kept && !d.rest && !d.planned && "border-transparent bg-muted/60",
                d.date === week.today && "ring-2 ring-primary ring-offset-1 ring-offset-background",
              )}
              title={d.kept ? t("dayKept") : d.rest ? t("dayRest") : d.planned ? t("dayPlanned") : undefined}
            >
              {d.kept ? "✓" : d.rest ? <Coffee className="h-3.5 w-3.5" /> : null}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
