"use client";

/**
 * The stability map (خريطة الثبات): 30 squares, one for each juz, coloured by
 * how well it is held today. Tapping a juz shows its memorized pages. Weakness
 * is a gentle call to review, never a loss (docs/DESIGN.md).
 */

import { juzOfPage } from "@halaqat/types";
import { ArrowUp, Sparkles } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { useExamHints } from "@/hooks/use-exam-lab";
import {
  type JuzStability,
  type MemoryMap as MemoryMapData,
  type StabilityLabel,
  useMyMemory,
  useStudentMemory,
} from "@/hooks/use-memory-map";
import { cn, joinList } from "@/lib/utils";

const LABEL_STYLE: Record<StabilityLabel, string> = {
  stable: "bg-success/15 text-success border-success/40",
  soon: "bg-info/15 text-info border-info/40",
  calling: "bg-attention/15 text-attention border-attention/40",
};

interface MemoryMapProps {
  data: MemoryMapData | undefined;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  /** "mine" speaks to the student, "student" to staff about the student */
  voice: "mine" | "student";
  /** For staff: the student, so a juz also shows where they stumble */
  studentId?: string;
}

export function MemoryMap({ data, isLoading, isError, onRetry, voice, studentId }: MemoryMapProps) {
  const t = useTranslations("MemoryMap");
  // The juz stays in place while the sheet slides away, so it never flashes empty
  const [open, setOpen] = useState<JuzStability | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);

  if (isLoading) return <Skeleton className="h-64 w-full rounded-3xl" />;
  if (isError || !data) {
    return (
      <Card className="rounded-3xl">
        <CardContent className="flex items-center justify-between gap-2 p-4">
          <p className="text-muted-foreground">{t("loadError")}</p>
          <Button variant="outline" onClick={onRetry}>
            {t("retry")}
          </Button>
        </CardContent>
      </Card>
    );
  }
  const started = data.juz.filter((j) => j.score !== null);
  const juzPages = open ? data.pages.filter((p) => juzOfPage(p.page) === open.juz) : [];

  return (
    <Card className="rounded-3xl">
      <CardContent className="space-y-3 p-4">
        <div>
          <p className="flex items-center gap-2 font-bold">
            <Sparkles className="h-5 w-5 text-success" />
            {t("title")}
          </p>
          <p className="text-sm text-muted-foreground">{started.length === 0 ? t(`empty.${voice}`) : t("hint")}</p>
        </div>

        {started.length > 0 && (
          <>
            <div className="grid max-w-md grid-cols-6 gap-1.5">
              {data.juz.map((j) => (
                <button
                  key={j.juz}
                  type="button"
                  disabled={j.score === null}
                  onClick={() => {
                    setOpen(j);
                    setSheetOpen(true);
                  }}
                  aria-label={j.score === null ? t("juzEmpty", { juz: j.juz }) : t("juzScore", { juz: j.juz, score: j.score })}
                  className={cn(
                    "flex aspect-square flex-col items-center justify-center rounded-lg border text-xs font-semibold",
                    j.label ? LABEL_STYLE[j.label] : "border-dashed text-muted-foreground",
                  )}
                >
                  <span>{j.juz}</span>
                  {j.score !== null && <span className="text-[10px] font-normal">{j.score}</span>}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-3 text-xs">
              {(["stable", "soon", "calling"] as const).map((label) => (
                <span key={label} className="flex items-center gap-1">
                  <span className={cn("h-3 w-3 rounded border", LABEL_STYLE[label])} />
                  {t(`label.${label}`)}
                </span>
              ))}
            </div>
          </>
        )}
      </CardContent>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto">
          {open && (
            <>
              <SheetHeader>
                <SheetTitle>{t("juzTitle", { juz: open.juz })}</SheetTitle>
                <SheetDescription>
                  {t("juzSummary", { score: open.score ?? 0, learned: open.learnedPages, total: open.totalPages })}
                  {open.change !== null && open.change > 0 && (
                    <span className="ms-2 inline-flex items-center text-success">
                      <ArrowUp className="h-3 w-3" />
                      {t("better", { change: open.change })}
                    </span>
                  )}
                </SheetDescription>
              </SheetHeader>
              {studentId && <JuzStumbles studentId={studentId} juz={open.juz} />}
              <ul className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
                {juzPages.map((p) => (
                  <li key={p.page} className={cn("rounded-lg border p-2 text-center text-sm", LABEL_STYLE[p.label])}>
                    <p className="font-semibold">{t("page", { page: p.page })}</p>
                    <p className="text-xs">{t(`label.${p.label}`)}</p>
                  </li>
                ))}
              </ul>
            </>
          )}
        </SheetContent>
      </Sheet>
    </Card>
  );
}

/** A student's map on their profile (staff). */
export function StudentMemoryMap({ studentId }: { studentId: string }) {
  const { data, isLoading, isError, refetch } = useStudentMemory(studentId);
  return (
    <MemoryMap data={data} isLoading={isLoading} isError={isError} onRetry={() => refetch()} voice="student" studentId={studentId} />
  );
}

/** The signed-in student's own map on their home page. */
export function MyMemoryMap() {
  const { data, isLoading, isError, refetch } = useMyMemory();
  return <MemoryMap data={data} isLoading={isLoading} isError={isError} onRetry={() => refetch()} voice="mine" />;
}

/** For staff: the pages of a juz the student stumbles on most (from recitations and exams). */
function JuzStumbles({ studentId, juz }: { studentId: string; juz: number }) {
  const t = useTranslations("ExamLab");
  const locale = useLocale();
  const { data } = useExamHints(studentId, juz);
  if (!data?.stumbles.length) return null;
  return (
    <p className="mt-3 text-sm">
      <span className="font-semibold">{t("stumblesTitle")}</span>{" "}
      {joinList(
        data.stumbles.map((s) => t("stumble", { page: s.page, mistakes: s.mistakes })),
        locale,
      )}
    </p>
  );
}
