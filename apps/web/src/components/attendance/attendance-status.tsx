"use client";

/**
 * How each attendance status looks, in one place: the order a tap moves through,
 * its word, its icon and its colour (the app's status colours, so light and dark
 * both read). The register, the skipped-day card and the day's summary use it.
 */

import { AttendanceStatus } from "@halaqat/types";
import { AlertCircle, Check, CircleHelp, Clock, type LucideIcon, X } from "lucide-react";
import { useTranslations } from "next-intl";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** The order a tap moves a student through on the register */
export const ATTENDANCE_CYCLE = [
  AttendanceStatus.PRESENT,
  AttendanceStatus.ABSENT,
  AttendanceStatus.LATE,
  AttendanceStatus.EXCUSED,
] as const;

interface AttendanceLook {
  /** The word's key in the MyCircle messages */
  label: "present" | "absent" | "late" | "excused" | "unknownStatus";
  icon: LucideIcon;
  /** The colour of the word (it stays after a tap: a phone keeps the hover style) */
  text: string;
  /** A soft coloured background with the word's colour, for a tap button or a badge */
  soft: string;
}

export const ATTENDANCE_LOOK: Record<AttendanceStatus, AttendanceLook> = {
  [AttendanceStatus.PRESENT]: {
    label: "present",
    icon: Check,
    text: "text-success hover:text-success",
    soft: "border-success/30 bg-success/15 text-success hover:bg-success/25 hover:text-success",
  },
  [AttendanceStatus.ABSENT]: {
    label: "absent",
    icon: X,
    text: "text-destructive hover:text-destructive",
    soft: "border-destructive/30 bg-destructive/15 text-destructive hover:bg-destructive/25 hover:text-destructive",
  },
  [AttendanceStatus.LATE]: {
    label: "late",
    icon: Clock,
    text: "text-attention hover:text-attention",
    soft: "border-attention/30 bg-attention/15 text-attention hover:bg-attention/25 hover:text-attention",
  },
  [AttendanceStatus.EXCUSED]: {
    label: "excused",
    icon: AlertCircle,
    text: "text-info hover:text-info",
    soft: "border-info/30 bg-info/15 text-info hover:bg-info/25 hover:text-info",
  },
};

/** A status that this page doesn't know yet (the server can add one first): shown in words, never breaking the page */
const UNKNOWN_LOOK: AttendanceLook = {
  label: "unknownStatus",
  icon: CircleHelp,
  text: "text-muted-foreground hover:text-muted-foreground",
  soft: "bg-muted text-muted-foreground hover:bg-muted",
};

/** Whether this page knows the status (one the server added first isn't) */
export function isKnownAttendance(status: string): status is AttendanceStatus {
  return Object.hasOwn(ATTENDANCE_LOOK, status);
}

/** The look of a status read from the API */
export function attendanceLook(status: string): AttendanceLook {
  return isKnownAttendance(status) ? ATTENDANCE_LOOK[status] : UNKNOWN_LOOK;
}

/** A status as a small badge (a dash when the day has no status for the student) */
export function AttendanceBadge({ status, className }: { status?: AttendanceStatus; className?: string }) {
  const t = useTranslations("MyCircle");
  if (!status) return <span className="text-muted-foreground">-</span>;
  const look = attendanceLook(status);
  const Icon = look.icon;
  return (
    <Badge variant="outline" className={cn("gap-1 px-2 py-0.5 text-xs font-normal", look.soft, className)}>
      <Icon className="h-3 w-3" />
      {t(look.label)}
    </Badge>
  );
}
