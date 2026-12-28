"use client";

/**
 * "Your circle's goal", the third card of the student's home: what the whole
 * circle works toward, how far it is, and the student's part this week.
 */

import { PartyPopper, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useMyCircleGoal } from "@/hooks/use-circle-challenge";
import { formatDate } from "@/lib/utils";

import { goalText } from "./goal-text";

export function CircleGoalCard() {
  const t = useTranslations("CircleGoal");
  const locale = useLocale();
  const { data } = useMyCircleGoal();
  const goal = data?.current;

  // A calm home: no card when the circle has no goal running
  if (!goal) return null;

  return (
    <Card className="rounded-3xl border-info/30">
      <CardContent className="space-y-3 p-4">
        <p className="flex items-center gap-2 text-lg font-bold">
          <Users className="h-5 w-5 text-info" />
          {t("myTitle")}
        </p>
        <p className="text-base font-semibold">{goalText(t, goal.metric, goal.target)}</p>
        <Progress value={Math.min(100, (goal.progress / goal.target) * 100)} className="h-3" />
        <p className="text-sm text-muted-foreground">
          {t("progress", { progress: Math.min(goal.progress, goal.target), target: goal.target })}
          {" · "}
          {t("until", { date: formatDate(locale, goal.endDate, { day: "numeric", month: "long" }) })}
        </p>
        {goal.reached ? (
          <p className="flex items-center gap-2 text-sm font-semibold text-success">
            <PartyPopper className="h-4 w-4" />
            {t("reached")}
          </p>
        ) : (
          <p className="text-sm">{t("myWeek", { mine: goal.myWeek, cap: goal.weeklyCap })}</p>
        )}
        {goal.reward && <p className="text-sm text-muted-foreground">{t("reward", { reward: goal.reward })}</p>}
      </CardContent>
    </Card>
  );
}
