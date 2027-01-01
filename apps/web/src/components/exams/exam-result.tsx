"use client";

/**
 * How an exam's result looks everywhere: passed in the success colour, not
 * passed in the calm "needs a look" colour with a kind word (red is only for
 * errors and deleting, docs/DESIGN.md), not scored yet in grey.
 */

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** The text colour of a result (a score, a word) */
export function resultTextClass(passed: boolean | null | undefined): string {
  return passed === true ? "text-success" : passed === false ? "text-attention" : "text-muted-foreground";
}

/** A badge in the result's colour; its words default to passed / failed / pending */
export function ResultBadge({
  passed,
  children,
  className,
  title,
}: {
  passed: boolean | null | undefined;
  children?: ReactNode;
  className?: string;
  /** A hint on hover (the attempt's date and result) */
  title?: string;
}) {
  const t = useTranslations("Exams");
  const tLab = useTranslations("ExamLab");
  const look =
    passed === true
      ? "border-transparent bg-success text-success-foreground hover:bg-success/90"
      : passed === false
        ? // A tint with the normal text colour (docs/DESIGN.md: attention frames, never colours text on its tint)
          "border-attention/50 bg-attention/15 text-foreground hover:bg-attention/25"
        : "border-transparent bg-muted text-muted-foreground";
  return (
    <Badge className={cn(look, className)} title={title}>
      {children ?? (passed === true ? t("passed") : passed === false ? tLab("notYet") : t("pending"))}
    </Badge>
  );
}
