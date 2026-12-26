"use client";

/**
 * The teacher (or an admin) sets a student's memorization plan: where it
 * starts, which way it goes, how much is new and how much is reviewed each
 * study day, and on which days.
 */

import { Loader2, Trash2 } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { type MemorizationPlan, type PlanDirection, type PlanInput, useRemovePlan, useSavePlan } from "@/hooks/use-memorization-plan";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { cn } from "@/lib/utils";

import { WEEK_FROM_SATURDAY } from "./plan-format";

/** Half a page, or whole pages (as the API takes) */
const NEW_PAGE_STEPS = [0.5, 1, 2, 3, 4, 5];
const DEFAULT_PLAN: PlanInput = {
  direction: "backward",
  startPage: 604,
  targetPage: null,
  newPages: 1,
  reviewPages: 2,
  studyDays: [6, 0, 1, 2, 3, 4],
};
/** A known Sunday, to name the week days in the reader's language */
const A_SUNDAY = Date.UTC(2023, 0, 1);

interface PlanDialogProps {
  studentId: string;
  studentName: string;
  plan: MemorizationPlan | null | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** A page number typed in a box: a whole number from 1 to 604, or nothing. */
function parsePage(value: string): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 604 ? n : null;
}

export function PlanDialog({ studentId, studentName, plan, open, onOpenChange }: PlanDialogProps) {
  const t = useTranslations("Plan");
  const tCommon = useTranslations("Common");
  const tErrors = useTranslations("ApiErrors");
  const format = useFormatter();
  const { toast } = useToast();
  const save = useSavePlan(studentId);
  const remove = useRemovePlan(studentId);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const [direction, setDirection] = useState<PlanDirection>(DEFAULT_PLAN.direction);
  const [startPage, setStartPage] = useState("");
  const [targetPage, setTargetPage] = useState("");
  const [newPages, setNewPages] = useState(DEFAULT_PLAN.newPages);
  const [reviewPages, setReviewPages] = useState(String(DEFAULT_PLAN.reviewPages));
  const [studyDays, setStudyDays] = useState<number[]>(DEFAULT_PLAN.studyDays);

  // Start from the saved plan (or the usual start) each time the dialog opens
  useEffect(() => {
    if (!open) return;
    const from = plan ?? DEFAULT_PLAN;
    setDirection(from.direction);
    setStartPage(String(from.startPage));
    setTargetPage(from.targetPage ? String(from.targetPage) : "");
    setNewPages(from.newPages);
    setReviewPages(String(from.reviewPages));
    setStudyDays(from.studyDays);
  }, [open, plan]);

  const start = parsePage(startPage);
  const target = targetPage.trim() === "" ? null : parsePage(targetPage);
  const review = Number(reviewPages);
  const targetBad =
    targetPage.trim() !== "" &&
    (target === null || (start !== null && (direction === "forward" ? target < start : target > start)));
  const reviewBad = !Number.isInteger(review) || review < 0 || review > 40;
  const canSave = start !== null && !targetBad && !reviewBad && studyDays.length > 0 && !save.isPending;

  const toggleDay = (day: number) =>
    setStudyDays((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]));

  const handleSave = async () => {
    if (!canSave || start === null) return;
    try {
      await save.mutateAsync({ direction, startPage: start, targetPage: target, newPages, reviewPages: review, studyDays });
      toast({ title: t("saved") });
      onOpenChange(false);
    } catch (error) {
      toast({ variant: "destructive", title: t("saveFailed"), description: getApiErrorMessage(error, tErrors) });
    }
  };

  const handleRemove = async () => {
    try {
      await remove.mutateAsync();
      toast({ title: t("removed") });
      setConfirmRemove(false);
      onOpenChange(false);
    } catch (error) {
      toast({ variant: "destructive", title: t("saveFailed"), description: getApiErrorMessage(error, tErrors) });
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-md max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("dialogTitle", { name: studentName })}</DialogTitle>
            <DialogDescription>{t("dialogDescription")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label>{t("direction")}</Label>
              <Select value={direction} onValueChange={(v) => setDirection(v as PlanDirection)}>
                <SelectTrigger className="h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="backward">{t("backward")}</SelectItem>
                  <SelectItem value="forward">{t("forward")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label htmlFor="plan-start">{t("startPage")}</Label>
                <Input
                  id="plan-start"
                  inputMode="numeric"
                  value={startPage}
                  onChange={(e) => setStartPage(e.target.value.replace(/\D/g, ""))}
                  className="h-11"
                  aria-invalid={start === null}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="plan-target">{t("targetPage")}</Label>
                <Input
                  id="plan-target"
                  inputMode="numeric"
                  placeholder={t(direction === "forward" ? "targetToEnd" : "targetToStart")}
                  value={targetPage}
                  onChange={(e) => setTargetPage(e.target.value.replace(/\D/g, ""))}
                  className="h-11"
                  aria-invalid={targetBad}
                />
              </div>
            </div>
            {targetBad && <p className="text-xs text-destructive">{t("targetBehind")}</p>}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>{t("newPages")}</Label>
                <Select value={String(newPages)} onValueChange={(v) => setNewPages(Number(v))}>
                  <SelectTrigger className="h-11">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {NEW_PAGE_STEPS.map((n) => (
                      <SelectItem key={n} value={String(n)}>
                        {n === 0.5 ? t("halfPageOption") : t("pageCount", { count: n })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="plan-review">{t("reviewPages")}</Label>
                <Input
                  id="plan-review"
                  inputMode="numeric"
                  value={reviewPages}
                  onChange={(e) => setReviewPages(e.target.value.replace(/\D/g, ""))}
                  className="h-11"
                  aria-invalid={reviewBad}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t("studyDays")}</Label>
              <div className="flex flex-wrap gap-1.5">
                {WEEK_FROM_SATURDAY.map((day) => {
                  const on = studyDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggleDay(day)}
                      className={cn(
                        "h-10 min-w-12 rounded-lg border px-2 text-sm transition-colors",
                        on ? "bg-primary text-primary-foreground border-primary" : "bg-background hover:bg-muted",
                      )}
                    >
                      {format.dateTime(new Date(A_SUNDAY + day * 86_400_000), { weekday: "short", timeZone: "UTC" })}
                    </button>
                  );
                })}
              </div>
              {studyDays.length === 0 && <p className="text-xs text-destructive">{t("pickADay")}</p>}
            </div>
          </div>

          <DialogFooter className="gap-2 sm:justify-between">
            {plan ? (
              <Button variant="ghost" className="text-destructive" onClick={() => setConfirmRemove(true)}>
                <Trash2 className="h-4 w-4 me-1.5" />
                {t("remove")}
              </Button>
            ) : (
              <span />
            )}
            <Button onClick={handleSave} disabled={!canSave}>
              {save.isPending && <Loader2 className="h-4 w-4 me-1.5 animate-spin" />}
              {tCommon("save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={confirmRemove}
        onOpenChange={setConfirmRemove}
        title={t("removeTitle")}
        description={t("removeDescription", { name: studentName })}
        confirmLabel={t("remove")}
        variant="destructive"
        isPending={remove.isPending}
        onConfirm={handleRemove}
      />
    </>
  );
}
