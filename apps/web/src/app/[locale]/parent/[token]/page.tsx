"use client";

/**
 * A parent's weekly report on their child: opened with the secret link and
 * the 6-digit code on the student's card, then remembered on this device.
 * No account, no jargon: the week in a few words (days kept, one strength,
 * one step), attendance, pages, what's next, and the teacher's note.
 */

import { ArrowLeftCircle, BookOpen, CalendarCheck, KeyRound, Loader2, MessageSquareQuote, RotateCcw, Sparkles } from "lucide-react";
import { useParams } from "next/navigation";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";

import { pagesText } from "@/components/plans/plan-format";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { type ParentReport, useOpenParentReport } from "@/hooks/use-parent-access";
import { getApiErrorMessage } from "@/lib/api-error";

const rememberStorageKey = (token: string) => `halaqat:parent:${token}`;

/** This device's key for a link; a browser that blocks storage just asks for the code each time */
const deviceKey = {
  get(token: string): string | null {
    try {
      return localStorage.getItem(rememberStorageKey(token));
    } catch {
      return null;
    }
  },
  set(token: string, key: string): void {
    try {
      localStorage.setItem(rememberStorageKey(token), key);
    } catch {
      // storage blocked: nothing to keep
    }
  },
  remove(token: string): void {
    try {
      localStorage.removeItem(rememberStorageKey(token));
    } catch {
      // storage blocked: nothing kept
    }
  },
};

export default function ParentReportPage() {
  const { token } = useParams<{ token: string }>();
  const t = useTranslations("ParentReport");
  const tErrors = useTranslations("ApiErrors");
  const open = useOpenParentReport();
  const [report, setReport] = useState<ParentReport | null>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checkingDevice, setCheckingDevice] = useState(true);

  const tryOpen = useCallback(
    async (body: { code?: string; remember?: string }) => {
      setError(null);
      try {
        const out = await open.mutateAsync({ token, ...body });
        setReport(out.report);
        deviceKey.set(token, out.remember);
      } catch (err) {
        const status = (err as { response?: { status?: number } }).response?.status;
        // The key is dropped only when the server says it no longer works (a
        // new link, or a key too old), never for a slow network or a busy server
        const keyRefused = !!body.remember && (status === 401 || status === 404);
        if (keyRefused) deviceKey.remove(token);
        // A refused key just asks for the code; a stopped link says so
        if (!(keyRefused && status === 401)) setError(getApiErrorMessage(err, tErrors));
      }
    },
    [open, token, tErrors],
  );

  // This device may have entered the code before
  useEffect(() => {
    const remember = deviceKey.get(token);
    if (remember) void tryOpen({ remember }).finally(() => setCheckingDevice(false));
    else setCheckingDevice(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the page opens
  }, [token]);

  if (checkingDevice) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </main>
    );
  }

  if (!report) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-background via-accent/20 to-primary/10 p-4">
        <Card className="w-full max-w-sm shadow-xl">
          <CardContent className="space-y-4 p-6 text-center">
            <KeyRound className="mx-auto h-10 w-10 text-primary" />
            <h1 className="text-xl font-semibold">{t("title")}</h1>
            <p className="text-sm text-muted-foreground">{t("enterCode")}</p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.length === 6) void tryOpen({ code });
              }}
            >
              <Input
                id="parent-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                className="h-14 text-center font-mono text-2xl tracking-[0.5em]"
                dir="ltr"
                aria-label={t("code")}
              />
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="h-12 w-full" disabled={code.length !== 6 || open.isPending}>
                {open.isPending && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
                {t("open")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  return <Report report={report} />;
}

/** The reference study's weekly word for parents: how the week was kept, one strength, one step. */
function WeekInWords({ week }: { week: ParentReport["week"] }) {
  const t = useTranslations("ParentReport.week");
  // With nothing planned (no plan or circle days yet) there is no line about days
  const kept =
    week.goal === 0
      ? week.rest
        ? t("restWeek")
        : null
      : week.kept >= week.goal
        ? t("keptAll")
        : t("kept", { kept: week.kept, goal: week.goal });
  const strength =
    week.strength?.kind === "HELD_JUZ"
      ? t("strength.HELD_JUZ", { juz: week.strength.juz })
      : week.strength?.kind === "NEW_PAGES"
        ? t("strength.NEW_PAGES", { pages: week.strength.pages })
        : null;
  const step = week.step.kind === "REVIEW_JUZ" ? t("step.REVIEW_JUZ", { juz: week.step.juz }) : t(`step.${week.step.kind}`);

  return (
    <Card className="border-success/30">
      <CardContent className="space-y-2 p-4 text-base">
        <p className="font-semibold">{t("title")}</p>
        {kept && <p>{kept}</p>}
        {strength && (
          <p className="flex items-start gap-2">
            <Sparkles className="mt-1 h-4 w-4 shrink-0 text-success" />
            {strength}
          </p>
        )}
        <p className="flex items-start gap-2">
          <ArrowLeftCircle className="mt-1 h-4 w-4 shrink-0 text-info ltr:rotate-180" />
          {step}
        </p>
      </CardContent>
    </Card>
  );
}

function Report({ report }: { report: ParentReport }) {
  const t = useTranslations("ParentReport");
  const tPlan = useTranslations("Plan");
  const locale = useLocale();
  const format = useFormatter();
  const week = report.attendance.thisWeek;
  const attended = week.present + week.late;
  const sessions = attended + week.absent + week.excused;
  const month = report.attendance.lastFourWeeks;
  const monthSessions = month.present + month.late + month.absent + month.excused;
  const lesson = report.plan.nextLesson;

  return (
    <main className="mx-auto max-w-lg space-y-4 p-4 pb-10">
      <header className="pt-2">
        <h1 className="text-2xl font-bold">{report.studentName}</h1>
        <p className="text-sm text-muted-foreground">
          {[report.mosqueName, report.circleName].filter(Boolean).join(" · ")}
        </p>
        <p className="text-xs text-muted-foreground">
          {t("weekOf", { date: format.dateTime(new Date(`${report.weekStart}T00:00:00Z`), { day: "numeric", month: "long", timeZone: "UTC" }) })}
        </p>
      </header>

      <WeekInWords week={report.week} />

      <Card>
        <CardContent className="space-y-3 p-4">
          <p className="flex items-center gap-2 font-semibold">
            <CalendarCheck className="h-5 w-5 text-success" />
            {t("thisWeek")}
          </p>
          <p className="text-lg">
            {sessions === 0 ? t("noSessionsYet") : t("attended", { attended, sessions })}
          </p>
          {sessions > 0 && <Progress value={(attended / sessions) * 100} className="h-2" />}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-2xl font-bold">{report.newPages.thisWeek}</p>
              <p className="text-xs text-muted-foreground">{t("newPages")}</p>
            </div>
            <div className="rounded-lg bg-muted/50 p-3 text-center">
              <p className="text-2xl font-bold">{report.reviewedPages.thisWeek}</p>
              <p className="text-xs text-muted-foreground">{t("reviewedPages")}</p>
            </div>
          </div>
        </CardContent>
      </Card>

      {report.plan.plan && (
        <Card>
          <CardContent className="space-y-2 p-4 text-base">
            <p className="font-semibold">{t("next")}</p>
            <p className="flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-success" />
              {lesson?.done
                ? tPlan("done")
                : lesson?.half
                  ? tPlan(lesson.half === "first" ? "firstHalf" : "secondHalf", { page: lesson.pages[0] ?? "" })
                  : `${tPlan("lesson")}: ${tPlan("pages", { pages: pagesText(lesson?.pages ?? [], locale) })}`}
            </p>
            {report.plan.dueReview.length > 0 && (
              <p className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-info" />
                {tPlan("review")}: {tPlan("pages", { pages: pagesText(report.plan.dueReview, locale) })}
              </p>
            )}
            {report.plan.progress && report.plan.progress.total > 0 && (
              <p className="text-xs text-muted-foreground">
                {tPlan("progress", { memorized: report.plan.progress.memorized, total: report.plan.progress.total })}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {report.teacherNote && (
        <Card className="border-primary/30 bg-primary/5">
          <CardContent className="space-y-1 p-4">
            <p className="flex items-center gap-2 font-semibold">
              <MessageSquareQuote className="h-5 w-5 text-primary" />
              {t("teacherNote")}
            </p>
            <p className="whitespace-pre-line">{report.teacherNote}</p>
            {report.noteUpdatedAt && (
              <p className="text-xs text-muted-foreground">
                {format.dateTime(new Date(report.noteUpdatedAt), { day: "numeric", month: "long" })}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-1 p-4 text-base">
          <p className="font-semibold">{t("lastFourWeeks")}</p>
          <p>{monthSessions === 0 ? t("noSessionsYet") : t("attended", { attended: month.present + month.late, sessions: monthSessions })}</p>
          <p>{t("newPagesMonth", { count: report.newPages.lastFourWeeks })}</p>
        </CardContent>
      </Card>
    </main>
  );
}
