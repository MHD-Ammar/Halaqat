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
import { type CircleRestDays, type RestDays, useAddRestDays, useRemoveRestDays, useRestDays } from "@/hooks/use-week";
import { getApiErrorMessage } from "@/lib/api-error";
import { formatDate } from "@/lib/utils";

/** "Jan 9" for one day, "Jan 9 to Jan 12" for a run of days */
export function restRangeText(range: Pick<RestDays, "startDate" | "endDate">, locale: string, to: string): string {
  const short = { month: "short", day: "numeric" } as const;
  const start = formatDate(locale, range.startDate, { weekday: "long", ...short });
  return range.startDate === range.endDate ? start : `${start} ${to} ${formatDate(locale, range.endDate, short)}`;
}

/** Whether the mosque's today falls in one of the circle's rest days */
export function isRestToday(data: CircleRestDays | undefined): boolean {
  return !!data?.restDays.some((r) => r.startDate <= data.today && data.today <= r.endDate);
}

/** The teacher's sheet for the circle's rest days: declare a run of days, or take one back */
export function RestDaysSheet({ circleId }: { circleId: string }) {
  const t = useTranslations("RestDays");
  const tErr = useTranslations("ApiErrors");
  const locale = useLocale();
  const { toast } = useToast();
  const { data } = useRestDays(circleId);
  const ranges = data?.restDays;
  const add = useAddRestDays(circleId);
  const remove = useRemoveRestDays(circleId);
  const [open, setOpen] = useState(false);
  // Empty until picked: the mosque's today is the default
  const [pickedStart, setStartDate] = useState("");
  const [pickedEnd, setEndDate] = useState("");
  const startDate = pickedStart || data?.today || "";
  const endDate = pickedEnd && pickedEnd >= startDate ? pickedEnd : startDate;
  const [reason, setReason] = useState("");

  const save = async () => {
    try {
      await add.mutateAsync({ startDate, endDate, reason: reason.trim() || undefined });
      setReason("");
      toast({ title: t("saved") });
    } catch (error) {
      toast({ variant: "destructive", title: t("saveFailed"), description: getApiErrorMessage(error, tErr) });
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
                onChange={(e) => setStartDate(e.target.value)}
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
                  onClick={() =>
                    remove.mutate(r.id, {
                      onSuccess: () => toast({ title: t("removed") }),
                      onError: (error) => toast({ variant: "destructive", title: t("removeFailed"), description: getApiErrorMessage(error, tErr) }),
                    })
                  }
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
