"use client";

/**
 * Asks about the circle's latest register of the past week that the teacher
 * didn't confirm, so that day counts for the students' badges. "Yes, they
 * came" saves it in one tap. "Not everyone came" lists that day's students to
 * mark the absent (or late, excused) ones, then saves; a student who recited
 * that day came, so present or late only. "Skip this day" (for a teacher who can't
 * say) leaves it unsaved and asks no more about it, for this account on this
 * phone (the card may then ask about an earlier day).
 */

import { AttendanceStatus } from "@halaqat/types";
import { CalendarCheck } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { type PreviousUnsaved, usePreviousUnsaved, useSavePreviousDay } from "@/hooks/use-today-session";
import { useUserProfile } from "@/hooks/use-user-profile";
import { readIds, writeStored } from "@/lib/stored-ids";

/** The order a tap moves a student through, as on the register */
const CYCLE = [AttendanceStatus.PRESENT, AttendanceStatus.ABSENT, AttendanceStatus.LATE, AttendanceStatus.EXCUSED];
const RECITED_CYCLE = [AttendanceStatus.PRESENT, AttendanceStatus.LATE];
const STATUS_LABEL = {
  [AttendanceStatus.PRESENT]: "present",
  [AttendanceStatus.ABSENT]: "absent",
  [AttendanceStatus.LATE]: "late",
  [AttendanceStatus.EXCUSED]: "excused",
} as const;
// The colour stays after a tap too (a phone keeps the hover style on the button tapped)
const STATUS_COLOR = {
  [AttendanceStatus.PRESENT]: "text-success hover:text-success",
  [AttendanceStatus.ABSENT]: "text-destructive hover:text-destructive",
  [AttendanceStatus.LATE]: "text-attention hover:text-attention",
  [AttendanceStatus.EXCUSED]: "text-info hover:text-info",
} as const;

const hiddenKey = (userId: string, circleId: string) => `halaqat.previousDayHidden.${userId}.${circleId}`;

/**
 * Adds one more skipped register to those skipped (the last 20 of a circle:
 * the card asks about a week at most), and keeps them on the phone
 */
function hideDay(key: string, hidden: readonly string[], sessionId: string): string[] {
  const next = [...new Set([...hidden, ...readIds(key)])].filter((id) => id !== sessionId).concat(sessionId).slice(-20);
  writeStored(key, JSON.stringify(next)); // blocked storage: skipped for this visit only
  return next;
}

export function PreviousDayCard({ circleId, className }: { circleId: string | undefined; className?: string }) {
  const { data: profile } = useUserProfile();
  const key = profile?.id && circleId ? hiddenKey(profile.id, circleId) : null;
  // Read at once (not in an effect), so a skipped day never shows for a moment
  // (and kept in memory per circle too, for a phone that can't store them)
  const [skipped, setSkipped] = useState<Record<string, string[]>>({});
  // (the newest 20 are sent: the server reads no more)
  const hidden = useMemo(
    () => (!key ? [] : [...new Set([...readIds(key), ...(skipped[key] ?? [])])].slice(-20)),
    [key, skipped],
  );
  const { data: previous } = usePreviousUnsaved(circleId, hidden, !!key);

  if (!previous || !key) return null;
  return (
    <PreviousDay
      key={previous.id}
      previous={previous}
      circleId={circleId}
      className={className}
      onSkip={() => setSkipped((current) => ({ ...current, [key]: hideDay(key, hidden, previous.id) }))}
    />
  );
}

function PreviousDay({
  previous,
  circleId,
  className,
  onSkip,
}: {
  previous: PreviousUnsaved;
  circleId: string | undefined;
  className?: string;
  onSkip: () => void;
}) {
  const t = useTranslations("MyCircle");
  const tCommon = useTranslations("Common");
  const format = useFormatter();
  const { toast } = useToast();
  const save = useSavePreviousDay(circleId);
  const [marking, setMarking] = useState(false);
  const [marks, setMarks] = useState<ReadonlyMap<string, AttendanceStatus>>(new Map());
  const day = format.dateTime(new Date(`${previous.date}T12:00:00`), { weekday: "long", day: "numeric", month: "long" });

  const handleSave = async () => {
    try {
      await save.mutateAsync({ previous, marks });
      toast({ title: tCommon("success"), description: t("attendanceSaved") });
    } catch {
      toast({ title: tCommon("error"), description: t("attendanceSaveFailed"), variant: "destructive" });
    }
  };

  // A student who recited that day came: present or late only
  const toggle = (id: string, recited: boolean) =>
    setMarks((current) => {
      const next = new Map(current);
      const cycle = recited ? RECITED_CYCLE : CYCLE;
      const status = cycle[(cycle.indexOf(current.get(id) ?? AttendanceStatus.PRESENT) + 1) % cycle.length]!;
      if (status === AttendanceStatus.PRESENT) next.delete(id);
      else next.set(id, status);
      return next;
    });

  return (
    <div className={`rounded-lg border border-attention/30 bg-attention/10 p-3 ${className ?? ""}`}>
      <div className="flex items-start gap-2">
        <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0 text-attention" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-medium">{t("previousUnsavedTitle", { day })}</p>
          <p className="text-sm text-muted-foreground">
            {marking ? t("previousUnsavedMarkHint") : t("previousUnsavedText", { count: previous.students.length })}
          </p>
        </div>
      </div>
      {marking && (
        <ul className="mt-3 space-y-1">
          {previous.students.map((student) => {
            const status = marks.get(student.id) ?? AttendanceStatus.PRESENT;
            return (
              <li key={student.id} className="flex items-center justify-between gap-2 rounded-md bg-background/60 px-2 py-1">
                <span className="min-w-0 truncate text-sm">
                  {student.name}
                  {student.recited && <span className="ms-2 text-xs text-muted-foreground">{t("previousUnsavedRecited")}</span>}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className={`min-w-[80px] ${STATUS_COLOR[status]}`}
                  disabled={save.isPending}
                  onClick={() => toggle(student.id, student.recited)}
                >
                  {t(STATUS_LABEL[status])}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap justify-end gap-2">
        {marking ? (
          <>
            <Button variant="ghost" size="sm" disabled={save.isPending} onClick={onSkip}>
              {t("previousUnsavedSkip")}
            </Button>
            <Button size="sm" disabled={save.isPending} onClick={handleSave}>
              {t("previousUnsavedSave")}
            </Button>
          </>
        ) : (
          <>
            <Button variant="ghost" size="sm" disabled={save.isPending} onClick={onSkip}>
              {t("previousUnsavedSkip")}
            </Button>
            <Button variant="outline" size="sm" disabled={save.isPending} onClick={() => setMarking(true)}>
              {t("previousUnsavedNo")}
            </Button>
            <Button size="sm" disabled={save.isPending} onClick={handleSave}>
              {t("previousUnsavedYes")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
