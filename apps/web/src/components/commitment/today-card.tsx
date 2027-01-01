"use client";

/**
 * "Your wird today", the first card of the student's home: this week's
 * commitment, what to memorize next and what to review, "I reviewed at home
 * today", and the daily reminder.
 */

import { CalendarClock } from "lucide-react";
import { useTranslations } from "next-intl";

import { PlanLines } from "@/components/plans/plan-lines";
import { ErrorState } from "@/components/shared/error-state";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useMyPlan } from "@/hooks/use-memorization-plan";
import { useMyWeek } from "@/hooks/use-week";

import { HomeReviewSheet } from "./home-review-sheet";
import { ReminderSheet } from "./reminder-sheet";
import { WeekProgress } from "./week-progress";

export function TodayCard() {
  const t = useTranslations("Week");
  const tPlan = useTranslations("Plan");
  const { data: week, isLoading: weekLoading } = useMyWeek();
  const { data: today, isLoading: planLoading, isError: planFailed, refetch: refetchPlan, isFetching: planFetching } = useMyPlan();

  return (
    <Card className="rounded-3xl border-success/30">
      <CardContent className="space-y-4 p-4">
        <p className="flex items-center gap-2 text-lg font-bold">
          <CalendarClock className="h-5 w-5 text-success" />
          {t("todayTitle")}
        </p>
        {weekLoading ? <Skeleton className="h-28 w-full rounded-2xl" /> : week ? <WeekProgress week={week} /> : null}
        <div className="border-t pt-3">
          {planFailed && !today ? (
            // (not "no plan yet": the plan may be there and only failed to load)
            <ErrorState className="py-6" onRetry={() => void refetchPlan()} retrying={planFetching} />
          ) : planLoading ? (
            <Skeleton className="h-12 w-full" />
          ) : today?.plan ? (
            <PlanLines today={today} />
          ) : (
            <p className="text-base text-muted-foreground">{t("noPlan")}</p>
          )}
        </div>
        {today?.progress && today.progress.total > 0 && (
          <div className="space-y-1">
            <Progress value={(today.progress.memorized / today.progress.total) * 100} className="h-2" />
            <p className="text-xs text-muted-foreground">
              {tPlan("progress", { memorized: today.progress.memorized, total: today.progress.total })}
            </p>
          </div>
        )}
        {!planLoading && <HomeReviewSheet dueReview={today?.dueReview ?? []} />}
        <ReminderSheet />
      </CardContent>
    </Card>
  );
}
