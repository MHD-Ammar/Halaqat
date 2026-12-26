"use client";

/**
 * A student's memorization plan on their profile page (staff): today's lesson
 * and review, how far they are, and a button to set or change the plan for
 * their teacher or an admin.
 */

import { CalendarClock, Pencil } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { useStudentPlan } from "@/hooks/use-memorization-plan";

import { PlanDialog } from "./plan-dialog";
import { PlanLines } from "./plan-lines";

interface StudentPlanCardProps {
  studentId: string;
  studentName: string;
  /** Teachers and admins can change the plan; supervisors only read it */
  canEdit: boolean;
}

export function StudentPlanCard({ studentId, studentName, canEdit }: StudentPlanCardProps) {
  const t = useTranslations("Plan");
  const { data: today, isLoading, isError } = useStudentPlan(studentId);
  const [open, setOpen] = useState(false);

  if (isError) return null;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarClock className="h-5 w-5 text-primary" />
          {t("title")}
        </CardTitle>
        {canEdit && !isLoading && (
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            <Pencil className="h-4 w-4 me-1.5" />
            {today?.plan ? t("edit") : t("set")}
          </Button>
        )}
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <Skeleton className="h-10 w-full" />
        ) : (
          <>
            <PlanLines today={today} />
            {today?.progress && today.progress.total > 0 && (
              <div className="space-y-1">
                <Progress value={(today.progress.memorized / today.progress.total) * 100} className="h-2" />
                <p className="text-xs text-muted-foreground">
                  {t("progress", { memorized: today.progress.memorized, total: today.progress.total })}
                </p>
              </div>
            )}
          </>
        )}
      </CardContent>
      {canEdit && (
        <PlanDialog studentId={studentId} studentName={studentName} plan={today?.plan} open={open} onOpenChange={setOpen} />
      )}
    </Card>
  );
}
