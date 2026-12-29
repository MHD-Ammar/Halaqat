"use client";

/**
 * The teacher (or an admin or supervisor) sets a goal for the whole circle:
 * what it counts, how much, each student's weekly cap, the dates and the
 * reward. The sheet shows the running goal's progress instead once there is one.
 */

import { CircleChallengeMetric, suggestedWeeklyCap } from "@halaqat/types";
import { Target, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import {
  type CircleChallenge,
  useCircleChallenges,
  useCreateCircleChallenge,
  useRemoveCircleChallenge,
} from "@/hooks/use-circle-challenge";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { addDays, cn, daysInRange, formatDate } from "@/lib/utils";

import { goalText } from "./goal-text";

const METRICS = [CircleChallengeMetric.REVIEW_PAGES, CircleChallengeMetric.NEW_PAGES, CircleChallengeMetric.ATTENDANCE];
const DEFAULT_DAYS = 28;

export function CircleGoalSheet({ circleId }: { circleId: string }) {
  const t = useTranslations("CircleGoal");
  const tCommon = useTranslations("Common");
  const tErr = useTranslations("ApiErrors");
  const locale = useLocale();
  const { toast } = useToast();
  const { data } = useCircleChallenges(circleId);
  const create = useCreateCircleChallenge(circleId);
  const remove = useRemoveCircleChallenge(circleId);

  const [open, setOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<CircleChallenge | null>(null);
  const [metric, setMetric] = useState(CircleChallengeMetric.REVIEW_PAGES);
  const [target, setTarget] = useState(100);
  const [pickedCap, setCap] = useState<number | null>(null);
  const [pickedStart, setStart] = useState("");
  const [pickedEnd, setEnd] = useState("");
  const [reward, setReward] = useState("");

  const today = data?.today ?? "";
  const startDate = pickedStart || today;
  const endDate = pickedEnd || (startDate ? addDays(startDate, DEFAULT_DAYS - 1) : "");
  const cap = pickedCap ?? suggestedWeeklyCap(target, data?.students ?? 0, startDate && endDate ? daysInRange(startDate, endDate) : DEFAULT_DAYS);
  const running = data?.challenges.find((c) => c.endDate >= today && c.startDate <= today);
  const coming = data?.challenges.find((c) => c.startDate > today);
  const current = running ?? coming;
  const past = data?.challenges.filter((c) => c.endDate < today) ?? [];
  const dateText = (day: string) => formatDate(locale, day, { day: "numeric", month: "long" });

  const save = async () => {
    try {
      await create.mutateAsync({ metric, target, weeklyCap: cap, startDate, endDate, reward: reward.trim() || undefined });
      toast({ title: t("saved") });
    } catch (error) {
      toast({ variant: "destructive", title: t("saveFailed"), description: getApiErrorMessage(error, tErr) });
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Target className="h-4 w-4" />
          {t("open")}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto">
        <SheetHeader className="text-start">
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{t("description")}</SheetDescription>
        </SheetHeader>

        {current ? (
          <div className="mt-4 space-y-3 rounded-lg border p-4">
            <p className="text-base font-semibold">{goalText(t, current.metric, current.target)}</p>
            <Progress value={Math.min(100, (current.progress / current.target) * 100)} className="h-3" />
            <p className="text-sm text-muted-foreground">
              {t("progress", { progress: Math.min(current.progress, current.target), target: current.target })}
              {" · "}
              {t("dates", { start: dateText(current.startDate), end: dateText(current.endDate) })}
            </p>
            <p className="text-sm">{t("capLine", { cap: current.weeklyCap })}</p>
            {current.reward && <p className="text-sm text-muted-foreground">{t("reward", { reward: current.reward })}</p>}
            <Button variant="ghost" size="sm" className="gap-2 text-destructive" onClick={() => setConfirmRemove(current)}>
              <Trash2 className="h-4 w-4" />
              {t("remove")}
            </Button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="space-y-1">
              <Label>{t("metricLabel")}</Label>
              <div className="grid grid-cols-3 gap-2">
                {METRICS.map((m) => (
                  <Button
                    key={m}
                    type="button"
                    variant={m === metric ? "default" : "outline"}
                    className={cn("h-11 whitespace-normal px-2 text-xs")}
                    onClick={() => setMetric(m)}
                  >
                    {t(`metric.${m}`)}
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="goal-target">{t("targetLabel")}</Label>
                <Input id="goal-target" type="number" min={1} inputMode="numeric" value={target} onChange={(e) => setTarget(Math.max(1, Number(e.target.value) || 1))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="goal-cap">{t("capLabel")}</Label>
                <Input id="goal-cap" type="number" min={1} inputMode="numeric" value={cap} onChange={(e) => setCap(Math.max(1, Number(e.target.value) || 1))} />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t("capHint")}</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="goal-from">{t("from")}</Label>
                <Input id="goal-from" type="date" min={today} value={startDate} onChange={(e) => {
                    setStart(e.target.value);
                    // An end before the new start is dropped, so the default end follows the start
                    if (pickedEnd && pickedEnd < e.target.value) setEnd("");
                  }}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="goal-to">{t("to")}</Label>
                <Input id="goal-to" type="date" min={startDate} value={endDate} onChange={(e) => setEnd(e.target.value)} />
              </div>
            </div>
            <Input value={reward} maxLength={200} onChange={(e) => setReward(e.target.value)} placeholder={t("rewardPlaceholder")} aria-label={t("rewardPlaceholder")} />
            <p className="rounded-lg bg-muted p-3 text-sm">{goalText(t, metric, target)}</p>
            <Button className="h-12 w-full" onClick={save} disabled={create.isPending || !startDate}>
              {t("save")}
            </Button>
          </div>
        )}

        {past.length > 0 && (
          <div className="mt-6 space-y-2">
            <p className="text-sm font-semibold">{t("pastTitle")}</p>
            {past.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                <span>{goalText(t, c.metric, c.target)}</span>
                <span className={c.reached ? "font-semibold text-success" : "text-muted-foreground"}>
                  {c.reached ? t("pastReached") : t("progress", { progress: c.progress, target: c.target })}
                </span>
              </div>
            ))}
          </div>
        )}

        <ConfirmationDialog
          open={!!confirmRemove}
          onOpenChange={(o) => !o && setConfirmRemove(null)}
          title={t("removeTitle")}
          description={confirmRemove ? t("removeDescription", { goal: goalText(t, confirmRemove.metric, confirmRemove.target) }) : ""}
          confirmLabel={t("remove")}
          cancelLabel={tCommon("cancel")}
          variant="destructive"
          isPending={remove.isPending}
          onConfirm={async () => {
            if (!confirmRemove) return;
            try {
              await remove.mutateAsync(confirmRemove.id);
              toast({ title: t("removed") });
            } catch (error) {
              toast({ variant: "destructive", title: t("removeFailed"), description: getApiErrorMessage(error, tErr) });
            }
            setConfirmRemove(null);
          }}
        />
      </SheetContent>
    </Sheet>
  );
}
