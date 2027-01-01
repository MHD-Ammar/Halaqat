"use client";

import { Check, X, CheckCircle2, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { ResultBadge, resultTextClass } from "@/components/exams/exam-result";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ExamAttempt } from "@/hooks";
import { Link } from "@/i18n/routing";
import { cn, formatDate } from "@/lib/utils";

interface ExamCardItem {
    juz: number;
    attempts: ExamAttempt[];
}

interface ExamMasteryGridProps {
    data: ExamCardItem[] | undefined;
    studentId: string;
}

export function ExamMasteryGrid({ data, studentId }: ExamMasteryGridProps) {
    const t = useTranslations("Exams");
    const locale = useLocale();
    const tLab = useTranslations("ExamLab");

    // Helper to get data for a specific Juz
    const getJuzData = (juz: number) => {
        return data?.find((item) => item.juz === juz);
    };

    // Render badge for an attempt
    const renderAttemptBadge = (attempt: ExamAttempt) => {
        const Icon = attempt.passed === true ? Check : attempt.passed === false ? X : null;

        const result = attempt.passed === true ? t("passed") : attempt.passed === false ? tLab("notYet") : t("pending");
        const tooltipText = `${formatDate(locale, attempt.date)} - ${result}`;

        return (
            <ResultBadge key={attempt.examId} passed={attempt.passed} className="h-7 cursor-help px-2">
                <span title={tooltipText} className="inline-flex items-center gap-1">
                    {Icon && <Icon className="h-3 w-3" />}
                    {attempt.score !== null ? attempt.score : "-"}
                </span>
            </ResultBadge>
        );
    };

    return (
        <div className="rounded-md border">
            <Table>
                <TableHeader>
                    <TableRow className="bg-muted/50">
                        <TableHead className="w-[80px] text-center font-bold">{t("juz")}</TableHead>
                        <TableHead className="text-center w-[120px]">{t("attempt")} 1</TableHead>
                        <TableHead className="text-center w-[120px]">{t("attempt")} 2</TableHead>
                        <TableHead className="text-center w-[120px]">{t("attempt")} 3</TableHead>
                        <TableHead className="text-center">{t("status")}</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {Array.from({ length: 30 }, (_, i) => i + 1).map((juz) => {
                        const juzData = getJuzData(juz);
                        const attempts = juzData?.attempts || [];
                        const att1 = attempts.find(a => a.attemptNumber === 1);
                        const att2 = attempts.find(a => a.attemptNumber === 2);
                        const att3 = attempts.find(a => a.attemptNumber === 3);

                        // Determine final status
                        const isPassed = attempts.some(a => a.passed === true);
                        const latestAttempt = attempts[attempts.length - 1];
                        
                        return (
                            <TableRow key={juz} className="hover:bg-muted/20">
                                <TableCell className="text-center font-bold text-muted-foreground p-0">
                                    <Link 
                                      href={`/exams/${studentId}/${juz}`}
                                      className="block w-full h-full py-4 hover:bg-muted/50 transition-colors text-primary underline-offset-4 hover:underline"
                                    >
                                        {juz}
                                    </Link>
                                </TableCell>
                                <TableCell className="text-center">
                                    {att1 ? renderAttemptBadge(att1) : <span className="text-muted-foreground/30 text-xl">•</span>}
                                </TableCell>
                                <TableCell className="text-center">
                                    {att2 ? renderAttemptBadge(att2) : <span className="text-muted-foreground/30 text-xl">•</span>}
                                </TableCell>
                                <TableCell className="text-center">
                                    {att3 ? renderAttemptBadge(att3) : <span className="text-muted-foreground/30 text-xl">•</span>}
                                </TableCell>
                                <TableCell className="text-center">
                                    {isPassed ? (
                                        <div className={cn("flex items-center justify-center gap-2 font-medium", resultTextClass(true))}>
                                            <CheckCircle2 className="h-5 w-5" />
                                            <span>{t("passed")}</span>
                                        </div>
                                    ) : latestAttempt && latestAttempt.passed === false ? (
                                         <div className={cn("flex items-center justify-center gap-2 font-medium", resultTextClass(false))}>
                                            <XCircle className="h-5 w-5" />
                                            <span>{tLab("notYet")}</span>
                                        </div>
                                    ) : (
                                        <span className="text-muted-foreground text-sm">-</span>
                                    )}
                                </TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </div>
    );
}
