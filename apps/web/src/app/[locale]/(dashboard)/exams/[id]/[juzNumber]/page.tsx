"use client";

/** One juz of one student: the exams on it so far, and a button to start another */

import { ArrowLeft, BookOpen, Calendar, CheckCircle2, Clock, FileText, Trophy, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { use } from "react";

import { StatsCard } from "@/components/stats-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useStudentJuzExams, type Exam } from "@/hooks";
import { Link } from "@/i18n/routing";
import { cn, formatDate } from "@/lib/utils";

function ResultBadge({ passed }: { passed: Exam["passed"] }) {
  const t = useTranslations("Exams");
  if (passed === true) return <Badge className="bg-green-600 hover:bg-green-700">{t("passed")}</Badge>;
  if (passed === false) return <Badge variant="destructive">{t("failed")}</Badge>;
  return <Badge variant="secondary">{t("pending")}</Badge>;
}

export default function JuzHistoryPage({ params }: { params: Promise<{ id: string; juzNumber: string }> }) {
  const { id: studentId, juzNumber } = use(params);
  const t = useTranslations("Exams");
  const tCommon = useTranslations("Common");
  const locale = useLocale();
  const { data: exams = [], isLoading } = useStudentJuzExams(studentId, Number(juzNumber));

  const passedCount = exams.filter((exam) => exam.passed).length;
  const bestScore = exams.reduce((best, exam) => Math.max(best, exam.finalScore ?? 0), 0);

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-6">
      <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" asChild>
            <Link href={`/exams/${studentId}`} aria-label={tCommon("back")}>
              <ArrowLeft className="h-5 w-5 rtl:rotate-180" />
            </Link>
          </Button>
          <div>
            <h1 className="flex items-center gap-2 text-3xl font-bold">
              <BookOpen className="h-8 w-8 text-primary" />
              {t("juz")} {juzNumber}
            </h1>
            <p className="text-muted-foreground">{t("examHistory")}</p>
          </div>
        </div>
        <Button asChild size="lg" className="shadow-md">
          <Link href={`/exams/${studentId}/session?juz=${juzNumber}`}>{t("startNewExam")}</Link>
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        <StatsCard title={t("totalAttempts")} value={exams.length} icon={Clock} isLoading={isLoading} />
        <StatsCard
          title={t("timesPassed")}
          value={passedCount}
          icon={CheckCircle2}
          iconColor="text-green-500"
          isLoading={isLoading}
        />
        <StatsCard title={t("bestScore")} value={`${Math.round(bestScore)}%`} icon={Trophy} isLoading={isLoading} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("attemptsHistory")}</CardTitle>
          <CardDescription>{t("historyDesc")}</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-8 text-center text-muted-foreground">{tCommon("loading")}</div>
          ) : exams.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("date")}</TableHead>
                  <TableHead>{t("status")}</TableHead>
                  <TableHead>{t("score")}</TableHead>
                  <TableHead>{t("examiner")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {exams.map((exam) => (
                  <TableRow key={exam.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-muted-foreground" />
                        {formatDate(locale, exam.date)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <ResultBadge passed={exam.passed} />
                    </TableCell>
                    <TableCell>
                      <span className={cn("font-mono font-bold", exam.passed === true ? "text-success" : exam.passed === false ? "text-destructive" : "text-muted-foreground")}>
                        {exam.finalScore !== null ? `${Math.round(exam.finalScore)}%` : "-"}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <User className="h-3 w-3" />
                        {exam.examiner?.fullName ?? t("unknown")}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <div className="py-12 text-center text-muted-foreground">
              <FileText className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>{t("noAttemptsYet")}</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
