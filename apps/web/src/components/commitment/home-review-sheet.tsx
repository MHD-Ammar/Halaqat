"use client";

/**
 * "I reviewed today", inside the student's "your wird today" card: the
 * student picks the pages they reviewed at home, starting from today's due
 * review, for small activity points once a day. How well a page is held only
 * changes when the teacher hears it.
 */

import { HOME_REVIEW, juzOfPage } from "@halaqat/types";
import { Check, House } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { LevelUpModal } from "@/components/level-up-modal";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { type HomeReviewRecorded, useHomeReview, useRecordHomeReview } from "@/hooks/use-home-review";
import { useMyMemory } from "@/hooks/use-memory-map";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";

export function HomeReviewSheet({ dueReview }: { dueReview: number[] }) {
  const t = useTranslations("HomeReview");
  const tCommon = useTranslations("Common");
  const tErr = useTranslations("ApiErrors");
  const { toast } = useToast();
  const { data: review, isLoading: reviewLoading, isError: reviewError, refetch: refetchReview } = useHomeReview();
  const { data: memory, isLoading: memoryLoading, isError: memoryError, refetch: refetchMemory } = useMyMemory();
  const record = useRecordHomeReview();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<number[] | null>(null);
  const [juz, setJuz] = useState<number | null>(null);
  const [levelUp, setLevelUp] = useState<HomeReviewRecorded | null>(null);

  const memorized = useMemo(() => new Set(memory?.pages.map((p) => p.page) ?? []), [memory]);
  const due = useMemo(() => dueReview.filter((p) => memorized.has(p)), [dueReview, memorized]);
  // Today's due review is picked to start with; the student changes it as they like
  const selected = picked ?? due.slice(0, HOME_REVIEW.maxPages);
  const juzList = useMemo(() => [...new Set([...memorized].map(juzOfPage))].sort((a, b) => a - b), [memorized]);
  const juzPages = useMemo(
    () => (juz === null ? [] : [...memorized].filter((p) => juzOfPage(p) === juz).sort((a, b) => a - b)),
    [juz, memorized],
  );

  if (reviewLoading || memoryLoading) return <Skeleton className="h-12 w-full rounded-2xl" />;
  if (reviewError || memoryError || !review) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-2xl border p-3 text-sm">
        <span className="text-muted-foreground">{t("loadError")}</span>
        <Button
          variant="outline"
          size="sm"
          className="h-10"
          onClick={() => {
            if (reviewError) void refetchReview();
            if (memoryError) void refetchMemory();
          }}
        >
          {tCommon("retry")}
        </Button>
      </div>
    );
  }
  // Nothing memorized yet: there is nothing to review at home
  if (memorized.size === 0) return null;

  if (review.pages) {
    return (
      <>
        <p className="flex items-center gap-2 rounded-2xl bg-success/10 p-3 text-sm font-medium text-success">
          <Check className="h-4 w-4 shrink-0" />
          {t("done", { count: review.pages.length })}
        </p>
        {levelUp && (
          <LevelUpModal
            isOpen
            newLevel={levelUp.currentLevel}
            earnedXp={levelUp.xp}
            newEarnedXp={levelUp.earnedXp}
            onClose={() => setLevelUp(null)}
          />
        )}
      </>
    );
  }

  const toggle = (page: number) => {
    const next = selected.includes(page) ? selected.filter((p) => p !== page) : [...selected, page];
    if (next.length > HOME_REVIEW.maxPages) {
      toast({ title: t("tooMany", { max: HOME_REVIEW.maxPages }) });
      return;
    }
    setPicked(next);
  };

  const save = async () => {
    try {
      const result = await record.mutateAsync(selected);
      setOpen(false);
      if (result.levelUp) setLevelUp(result);
      toast({ title: t("saved", { xp: review.xp }) });
    } catch (error) {
      toast({ variant: "destructive", title: t("saveFailed"), description: getApiErrorMessage(error, tErr) });
    }
  };

  const chip = (page: number) => (
    <button
      key={page}
      type="button"
      aria-pressed={selected.includes(page)}
      onClick={() => toggle(page)}
      className={cn(
        "h-12 min-w-12 rounded-xl border px-3 text-base font-semibold",
        selected.includes(page) ? "border-success bg-success text-success-foreground" : "bg-background",
      )}
    >
      <span dir="ltr">{page}</span>
    </button>
  );

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" className="h-12 w-full gap-2 rounded-2xl text-base">
          <House className="h-5 w-5" />
          {t("open")}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto">
        <SheetHeader className="text-start">
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{t("description", { xp: review.xp })}</SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-4">
          {due.length > 0 && (
            <div className="space-y-2">
              <p className="text-sm font-semibold">{t("dueTitle")}</p>
              <div className="flex flex-wrap gap-2">{due.map(chip)}</div>
            </div>
          )}
          <div className="space-y-2">
            <p className="text-sm font-semibold">{t("otherTitle")}</p>
            <div className="flex flex-wrap gap-2">
              {juzList.map((j) => (
                <Button
                  key={j}
                  variant={juz === j ? "default" : "outline"}
                  size="sm"
                  className="h-10"
                  onClick={() => setJuz(juz === j ? null : j)}
                >
                  {t("juz", { juz: j })}
                </Button>
              ))}
            </div>
            {juzPages.length > 0 && <div className="flex flex-wrap gap-2">{juzPages.map(chip)}</div>}
          </div>
          <Button className="h-12 w-full text-base" onClick={save} disabled={record.isPending || selected.length === 0}>
            {selected.length === 0 ? t("pickFirst") : t("save", { count: selected.length })}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
