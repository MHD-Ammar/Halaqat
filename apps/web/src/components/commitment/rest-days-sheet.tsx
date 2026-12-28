"use client";

/**
 * The teacher declares rest days for the circle (exams, a holiday). They
 * leave the students' weekly goal, so a week of rest breaks nothing.
 */

import { Coffee, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useToast } from "@/hooks/use-toast";
import { type RestDays, useAddRestDays, useRemoveRestDays, useRestDays } from "@/hooks/use-week";
import { formatDate } from "@/lib/utils";

/** Today on this device, as YYYY-MM-DD */
function localToday(): string {
  return new Date().toLocaleDateString("en-CA");
}

/** "Jan 9" for one day, "Jan 9 to Jan 12" for a run of days */
export function restRangeText(range: Pick<RestDays, "startDate" | "endDate">, locale: string, to: string): string {
  const short = { month: "short", day: "numeric" } as const;
  const start = formatDate(locale, range.startDate, { weekday: "long", ...short });
  return range.startDate === range.endDate ? start : `${start} ${to} ${formatDate(locale, range.endDate, short)}`;
}

/** Whether today falls in one of the circle's rest days */
export function isRestToday(ranges: RestDays[] | undefined): boolean {
  const today = localToday();
  return !!ranges?.some((r) => r.startDate <= today && today <= r.endDate);
}

export function RestDaysSheet({ circleId }: { circleId: string }) {
  const t = useTranslations("RestDays");
  const locale = useLocale();
  const { toast } = useToast();
  const { data: ranges } = useRestDays(circleId);
  const add = useAddRestDays(circleId);
  const remove = useRemoveRestDays(circleId);
  const [open, setOpen] = useState(false);
  const [startDate, setStartDate] = useState(localToday);
  const [endDate, setEndDate] = useState(localToday);
  const [reason, setReason] = useState("");

  const save = async () => {
    try {
      await add.mutateAsync({ startDate, endDate: endDate < startDate ? startDate : endDate, reason: reason.trim() || undefined });
      setReason("");
      toast({ title: t("saved") });
    } catch (error) {
      const message = (error as { response?: { data?: { message?: string } } }).response?.data?.message;
      toast({ variant: "destructive", title: message ?? t("saveFailed") });
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Coffee className="h-4 w-4" />
          {t("open")}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto">
        <SheetHeader className="text-start">
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{t("description")}</SheetDescription>
        </SheetHeader>

        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="rest-from">{t("from")}</Label>
              <Input
                id="rest-from"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (endDate < e.target.value) setEndDate(e.target.value);
                }}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="rest-to">{t("to")}</Label>
              <Input id="rest-to" type="date" min={startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
          <Input value={reason} maxLength={100} onChange={(e) => setReason(e.target.value)} placeholder={t("reason")} aria-label={t("reason")} />
          <Button className="h-12 w-full" onClick={save} disabled={add.isPending || !startDate}>
            {t("add")}
          </Button>
        </div>

        <div className="mt-6 space-y-2">
          <p className="text-sm font-semibold">{t("listTitle")}</p>
          {!ranges?.length ? (
            <p className="text-sm text-muted-foreground">{t("none")}</p>
          ) : (
            ranges.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                <div>
                  <p className="text-sm font-medium">{restRangeText(r, locale, t("rangeTo"))}</p>
                  {r.reason && <p className="text-xs text-muted-foreground">{r.reason}</p>}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11 shrink-0"
                  aria-label={t("remove")}
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(r.id, { onSuccess: () => toast({ title: t("removed") }) })}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
