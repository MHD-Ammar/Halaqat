"use client";

/**
 * The student's daily reminder, at the foot of "your wird today" (ADR 0004):
 * a time they pick, once a day, only on a day with nothing done yet, and never
 * at night. Turning it on asks the browser for notifications first.
 */

import { reminderTimes } from "@halaqat/types";
import { Bell, BellOff } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useMyReminder, useSetReminder } from "@/hooks/use-reminder";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/api-error";
import { askForNotifications, letGoHere, madeWithKey, pushHere, pushSupport, turnOffPushHere, turnOnPush } from "@/lib/push";

const TIMES = reminderTimes();
/** The time offered first: after school, before the evening */
const SUGGESTED = "16:00";

/** "16:30" as the student reads a time, in their language */
function timeText(locale: string, time: string): string {
  const [hour, minute] = time.split(":").map(Number) as [number, number];
  return new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" }).format(new Date(2027, 0, 1, hour, minute));
}

export function ReminderSheet() {
  const t = useTranslations("Reminder");
  const tErr = useTranslations("ApiErrors");
  const locale = useLocale();
  const { toast } = useToast();
  // (this device's own subscription: undefined until looked up, null when it has none)
  const [device, setDevice] = useState<{ endpoint: string; key: ArrayBuffer | null } | null | undefined>(undefined);
  const { data, refetch } = useMyReminder(device === undefined ? undefined : (device?.endpoint ?? null));
  const save = useSetReminder();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void pushHere().then(setDevice);
  }, []);

  if (!data) return null;
  // (on for this device only when the server holds its subscription for this student, made with its key now)
  const onHere = !!data.time && data.here && !!device && !!data.pushKey && madeWithKey(device.key, data.pushKey);
  const time = picked ?? data.time ?? SUGGESTED;
  const support = open ? pushSupport() : "ready";
  // (a server without push keys sends nothing, so it offers nothing)
  if (!data.pushKey) return null;

  const turnOn = async () => {
    setBusy(true);
    try {
      if (!(await askForNotifications())) {
        toast({ variant: "destructive", title: t("deniedTitle"), description: t("denied") });
        return;
      }
      // (the server's key now, or nothing is touched: a page opened before its keys changed
      // mustn't drop a phone that works)
      const fresh = (await refetch({ throwOnError: true })).data;
      const pushKey = fresh?.pushKey;
      if (!fresh || !pushKey) return;
      const pushed = await turnOnPush(pushKey, locale);
      const here = await pushHere();
      try {
        // (saved with this device's endpoint, so the answer kept says this device gets it)
        await save.mutateAsync({ time, endpoint: here?.endpoint ?? null });
      } catch (error) {
        // (the time wasn't saved: a phone this student turned on just now is let go again, so it gets nothing)
        if (pushed.made || !fresh.here) {
          await turnOffPushHere();
          setDevice(await pushHere());
        }
        throw error;
      }
      toast({ title: t("on", { time: timeText(locale, time) }) });
      setDevice(here);
      setOpen(false);
    } catch (error) {
      toast({ variant: "destructive", title: t("failed"), description: getApiErrorMessage(error, tErr) });
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    try {
      // (the server drops every phone of the student; this one lets go in the browser only when it
      // was this student's, so another student's reminder on a shared phone stays)
      await save.mutateAsync({ time: null, endpoint: data.here ? null : (device?.endpoint ?? null) });
      if (data.here) {
        await letGoHere();
        setDevice(null);
      }
      toast({ title: t("off") });
      setOpen(false);
    } catch (error) {
      toast({ variant: "destructive", title: t("failed"), description: getApiErrorMessage(error, tErr) });
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setPicked(null);
      }}
    >
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" className="h-10 w-full gap-2 text-muted-foreground">
          {onHere ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}
          {onHere && data.time ? t("openOn", { time: timeText(locale, data.time) }) : t("openOff")}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[90vh] overflow-y-auto">
        <SheetHeader className="text-start">
          <SheetTitle>{t("title")}</SheetTitle>
          <SheetDescription>{t("description")}</SheetDescription>
        </SheetHeader>
        <div className="mt-4 space-y-4">
          <div className="space-y-1">
            <Label>{t("timeLabel")}</Label>
            <Select value={time} onValueChange={setPicked}>
              <SelectTrigger className="h-12 text-base">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="max-h-72">
                {TIMES.map((one) => (
                  <SelectItem key={one} value={one}>
                    {timeText(locale, one)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {support === "needsInstall" && <p className="rounded-2xl bg-muted p-3 text-sm">{t("needsInstall")}</p>}
          {support === "unsupported" && <p className="rounded-2xl bg-muted p-3 text-sm">{t("unsupported")}</p>}
          {support === "denied" && <p className="rounded-2xl bg-muted p-3 text-sm">{t("blocked")}</p>}
          {data.time && !onHere && <p className="rounded-2xl bg-muted p-3 text-sm">{t("otherDevice", { time: timeText(locale, data.time) })}</p>}
          <Button className="h-12 w-full text-base" onClick={turnOn} disabled={busy || save.isPending || support !== "ready"}>
            {onHere ? t("saveTime") : t("turnOn")}
          </Button>
          {data.time && (
            <Button variant="outline" className="h-12 w-full" onClick={turnOff} disabled={busy || save.isPending}>
              {t("turnOff")}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
