"use client";

/**
 * The goals the student's circle reached while they took part: everyone in
 * the circle shares the badge, since the goal was everyone's.
 */

import { Award } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { Card, CardContent } from "@/components/ui/card";
import { useMyCircleGoal } from "@/hooks/use-circle-challenge";
import { formatDate } from "@/lib/utils";

import { goalText } from "./goal-text";

export function CircleBadges() {
  const t = useTranslations("CircleGoal");
  const locale = useLocale();
  const { data } = useMyCircleGoal();
  const badges = data?.badges ?? [];

  return (
    <Card className="rounded-3xl">
      <CardContent className="space-y-3 p-4">
        <p className="flex items-center gap-2 text-lg font-bold">
          <Award className="h-5 w-5 text-success" />
          {t("badgesTitle")}
        </p>
        {badges.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("badgesNone")}</p>
        ) : (
          <ul className="space-y-2">
            {badges.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 rounded-2xl bg-success/10 p-3 text-sm">
                <span className="font-medium">{goalText(t, b.metric, b.target)}</span>
                <span className="text-muted-foreground">{formatDate(locale, b.endDate, { month: "short", year: "numeric" })}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
