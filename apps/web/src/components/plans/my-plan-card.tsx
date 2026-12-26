"use client";

/**
 * The student's own plan on their home page: what to memorize next and what
 * to review, so they can get ready before the circle.
 */

import { CalendarClock } from "lucide-react";
import { useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useMyPlan } from "@/hooks/use-memorization-plan";

import { PlanLines } from "./plan-lines";

export function MyPlanCard() {
  const t = useTranslations("Plan");
  const { data: today } = useMyPlan();

  // Nothing to show until the teacher sets a plan
  if (!today?.plan) return null;

  return (
    <Card className="rounded-3xl border-emerald-200/60 dark:border-emerald-500/20">
      <CardContent className="p-4 space-y-3">
        <p className="flex items-center gap-2 font-bold">
          <CalendarClock className="h-5 w-5 text-emerald-600" />
          {t("myTitle")}
        </p>
        <PlanLines today={today} />
        {today.progress && today.progress.total > 0 && (
          <div className="space-y-1">
            <Progress value={(today.progress.memorized / today.progress.total) * 100} className="h-2" />
            <p className="text-xs text-muted-foreground">
              {t("progress", { memorized: today.progress.memorized, total: today.progress.total })}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
