"use client";

/**
 * "Who is falling behind?": the supervisor's short list of students who need
 * a look, each with what happened and a suggested step (docs/DESIGN.md).
 */

import { BellRing, RefreshCw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAlerts } from "@/hooks/use-alerts";
import { Link } from "@/i18n/routing";

/** The list stays short: the rest open with one tap */
const SHOWN = 8;

export function AlertsCard() {
  const t = useTranslations("Alerts");
  const { data, isLoading, isError, refetch } = useAlerts();
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? data : data?.slice(0, SHOWN);

  return (
    <Card className="border-attention/40">
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <BellRing className="h-5 w-5 text-attention" />
          {t("title")}
        </CardTitle>
        <p className="text-sm text-muted-foreground">{t("description")}</p>
      </CardHeader>
      <CardContent className="space-y-2">
        {isLoading ? (
          <Skeleton className="h-24 w-full" />
        ) : isError ? (
          <div className="flex items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{t("error")}</span>
            <Button variant="outline" size="sm" className="gap-2" onClick={() => refetch()}>
              <RefreshCw className="h-4 w-4" />
              {t("retry")}
            </Button>
          </div>
        ) : !data?.length ? (
          <p className="text-sm text-muted-foreground">{t("none")}</p>
        ) : (
          <>
            {shown?.map((s) => (
              <Link
                key={s.studentId}
                href={`/students/${s.studentId}`}
                className="block rounded-lg border p-3 transition-colors hover:border-primary"
              >
                <p className="text-sm font-semibold">
                  {s.studentName} <span className="font-normal text-muted-foreground">· {s.circleName}</span>
                </p>
                <ul className="mt-1 space-y-1">
                  {s.alerts.map((a) => (
                    <li key={a.kind} className="text-sm">
                      <span className="text-attention">{t(`kind.${a.kind}`, { count: a.count ?? 0 })}</span>
                      <span className="text-muted-foreground"> {t(`step.${a.kind}`)}</span>
                    </li>
                  ))}
                </ul>
              </Link>
            ))}
            {!showAll && data.length > SHOWN && (
              <Button variant="ghost" size="sm" className="w-full" onClick={() => setShowAll(true)}>
                {t("more", { count: data.length - SHOWN })}
              </Button>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
