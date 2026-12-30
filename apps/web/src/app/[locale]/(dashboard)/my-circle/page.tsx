"use client";

/**
 * Dashboard Page - Today's Session
 *
 * The teacher's main view showing today's session with attendance management.
 */

import { AttendanceStatus, attendanceAfterScan } from "@halaqat/types";
import {
  Check,
  X,
  Clock,
  AlertCircle,
  Save,
  RefreshCw,
  Users,
  PlayCircle,
  Coffee,
} from "lucide-react";
import { useTranslations, useFormatter } from "next-intl";
import { useState, useMemo, useCallback, useEffect, useRef } from "react";

import { PreviousDayCard } from "@/components/attendance/previous-day-card";
import { QrAttendanceScanner } from "@/components/attendance/qr-attendance-scanner";
import { CircleGoalSheet } from "@/components/circle-challenge/circle-goal-sheet";
import { CircleSwitcher } from "@/components/circle-switcher";
import { isRestToday, RestDaysSheet } from "@/components/commitment/rest-days-sheet";
import { PlanLines } from "@/components/plans/plan-lines";
import { InstallAppCard } from "@/components/pwa/install-app-card";
import { StudentActionSheet } from "@/components/student-action-sheet";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardFooter,
} from "@/components/ui/card";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { useStartSession } from "@/hooks";
import { useCirclePlans } from "@/hooks/use-memorization-plan";
import { useSelectedCircle } from "@/hooks/use-selected-circle";
import { useToast } from "@/hooks/use-toast";
import {
  useTodaySession,
  useUpdateAttendance,
} from "@/hooks/use-today-session";
import { useRestDays } from "@/hooks/use-week";

/**
 * Status cycle order for toggling
 */
const STATUS_CYCLE: AttendanceStatus[] = [
  AttendanceStatus.PRESENT,
  AttendanceStatus.ABSENT,
  AttendanceStatus.LATE,
  AttendanceStatus.EXCUSED,
];

/**
 * Get initials from name
 */
function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export default function DashboardPage() {
  const { toast } = useToast();
  const t = useTranslations("MyCircle");
  const tCommon = useTranslations("Common");
  const tSession = useTranslations("DailySession");
  const tRest = useTranslations("RestDays");
  const format = useFormatter();

  // Local state for tracking changes
  const [localChanges, setLocalChanges] = useState<
    Record<string, AttendanceStatus>
  >({});

  // Calculate if there are unsaved changes
  const hasChanges = useMemo(
    () => Object.keys(localChanges).length > 0,
    [localChanges],
  );

  // The circle the teacher is working in (they can switch when they teach several).
  // While attendance is unsaved the page stays on its circle, even if the choice
  // changes in another tab; it follows the choice again once saved.
  const {
    circles,
    circleId: selectedCircleId,
    isLoading: profileLoading,
  } = useSelectedCircle();
  const [workingCircleId, setWorkingCircleId] = useState(selectedCircleId);
  useEffect(() => {
    if (!hasChanges) setWorkingCircleId(selectedCircleId);
  }, [selectedCircleId, hasChanges]);
  const circleId = hasChanges ? workingCircleId : selectedCircleId;
  const circleName = circles.find((c) => c.id === circleId)?.name;

  // Fetch today's session
  const {
    data: session,
    isLoading: sessionLoading,
    isError,
    refetch,
  } = useTodaySession(circleId);

  // Each student's next lesson and due review from their memorization plan
  const { data: plans } = useCirclePlans(session ? circleId : null);
  const { data: restDays } = useRestDays(circleId);

  // Mutation for saving attendance
  const updateMutation = useUpdateAttendance(session?.id);
  const startSessionMutation = useStartSession();

  const handleStartSession = async () => {
    if (!circleId) return;

    try {
      await startSessionMutation.mutateAsync(circleId);
      toast({
        title: tSession("sessionStarted"),
        description: tSession("sessionStartedDesc"),
      });
      // Force refetch session
      refetch();
    } catch {
      toast({
        variant: "destructive",
        title: tCommon("error"),
        description: t("sessionStartFailed"),
      });
    }
  };

  /**
   * Status display configuration
   * Moved inside component to use translations
   */
  const getStatusConfig = (status: AttendanceStatus) => {
    switch (status) {
      case AttendanceStatus.PRESENT:
        return {
          label: t("present"),
          color: "text-green-700",
          bgColor: "bg-green-100 hover:bg-green-200",
          icon: <Check className="w-4 h-4" />,
        };
      case AttendanceStatus.ABSENT:
        return {
          label: t("absent"),
          color: "text-red-700",
          bgColor: "bg-red-100 hover:bg-red-200",
          icon: <X className="w-4 h-4" />,
        };
      case AttendanceStatus.LATE:
        return {
          label: t("late"),
          color: "text-yellow-700",
          bgColor: "bg-yellow-100 hover:bg-yellow-200",
          icon: <Clock className="w-4 h-4" />,
        };
      case AttendanceStatus.EXCUSED:
      default:
        return {
          label: t("excused"),
          color: "text-gray-700",
          bgColor: "bg-gray-200 hover:bg-gray-300",
          icon: <AlertCircle className="w-4 h-4" />,
        };
    }
  };

  // Toggle attendance status for a student
  const toggleStatus = useCallback(
    (studentId: string, currentStatus: AttendanceStatus) => {
      const currentIndex = STATUS_CYCLE.indexOf(currentStatus);
      const nextIndex = (currentIndex + 1) % STATUS_CYCLE.length;
      const nextStatus = STATUS_CYCLE[nextIndex]!;

      // Find the original status from the session data
      const originalStatus = session?.attendances.find(
        (a) => a.studentId === studentId,
      )?.status;

      // Back to the saved status: the mark goes, unless a save is running (its
      // answer may change the row, so the teacher's last pick is kept as a mark)
      if (nextStatus === originalStatus && !updateMutation.isPending) {
        setLocalChanges((prev) => {
          const newState = { ...prev };
          delete newState[studentId];
          return newState;
        });
      } else {
        setLocalChanges((prev) => ({
          ...prev,
          [studentId]: nextStatus,
        }));
      }
    },
    [session?.attendances, updateMutation.isPending],
  );

  // Get effective status (local change or original)
  const getEffectiveStatus = useCallback(
    (studentId: string, originalStatus: AttendanceStatus): AttendanceStatus => {
      return localChanges[studentId] ?? originalStatus;
    },
    [localChanges],
  );

  // The rows nobody saved yet: confirming marks them present as they stand
  const unsavedIds = useMemo(
    () => (session?.attendances ?? []).filter((a) => !a.recordedAt).map((a) => a.studentId),
    [session?.attendances],
  );
  // The register the "did everyone else come?" dialog is about: it shows only
  // while the page is on that register (another circle chosen meanwhile hides it)
  const [confirmFor, setConfirmFor] = useState<string | null>(null);
  const confirmOpen = confirmFor !== null && confirmFor === session?.id;
  // Once the page moves to another register, the question is dropped (it doesn't come back later)
  useEffect(() => {
    setConfirmFor((current) => (current !== null && current !== session?.id ? null : current));
  }, [session?.id]);

  /**
   * Saves the teacher's marks, each as an update (the server counts every row
   * marked as saved, even one whose status was already the same), and the rows
   * in `confirm` that the teacher didn't mark, as they stand. Once saved, the
   * teacher's marks in `clear` leave the unsaved list (a mark made meanwhile
   * stays). With nothing to send it sends nothing and says nothing.
   * Returns the saved register, or null when the save failed.
   */
  const saveRows = useCallback(
    async (marks: Record<string, AttendanceStatus>, confirm: string[] = [], clear = marks) => {
      const updates = Object.entries(marks).map(([studentId, status]) => ({ studentId, status }));
      const confirmed = [...new Set(confirm)].filter((id) => !(id in marks));
      if (updates.length === 0 && confirmed.length === 0) return session ?? null;
      try {
        const register = await updateMutation.mutateAsync({ updates, confirmed });
        // A mark now equal to what the register holds, on a row already saved,
        // has nothing left to save (an unsaved row keeps it, to be saved)
        const holds = new Map(register.attendances.filter((a) => a.recordedAt).map((a) => [a.studentId, a.status]));
        setLocalChanges((current) => {
          const left = { ...current };
          for (const [id, status] of Object.entries(clear)) if (left[id] === status) delete left[id];
          for (const [id, status] of Object.entries(left)) if (holds.get(id) === status) delete left[id];
          return left;
        });
        toast({ title: tCommon("success"), description: t("attendanceSaved") });
        return register;
      } catch {
        toast({ title: tCommon("error"), description: t("attendanceSaveFailed"), variant: "destructive" });
        return null;
      }
    },
    [session, updateMutation, toast, t, tCommon],
  );

  // The latest marks, read after a save returns (marks made meanwhile included)
  const latestChanges = useRef(localChanges);
  useEffect(() => {
    latestChanges.current = localChanges;
  }, [localChanges]);

  // Save the marks. Then, if rows of today's open register are still unsaved,
  // ask at once whether everyone else came, so the day counts for them too
  const handleSave = useCallback(async () => {
    const register = await saveRows(localChanges);
    const others = register?.attendances.filter((a) => !a.recordedAt && !(a.studentId in latestChanges.current));
    if (register?.status === "OPEN" && others && others.length > 0) setConfirmFor(register.id);
  }, [localChanges, saveRows]);

  // Everyone else came: the unsaved rows the teacher hasn't marked are confirmed
  // as they stand (no status is sent for them, so a change made on another
  // device stays), and any mark made meanwhile is saved with them. The dialog
  // stays open when the save fails, to try again; Cancel only closes it (a save
  // already sent goes on, and its toast says how it ended).
  const othersToConfirm = useMemo(() => unsavedIds.filter((id) => !(id in localChanges)), [unsavedIds, localChanges]);
  // Nothing left to ask about (another device saved the rest meanwhile): the question goes
  useEffect(() => {
    if (confirmOpen && othersToConfirm.length === 0 && !hasChanges) setConfirmFor(null);
  }, [confirmOpen, othersToConfirm.length, hasChanges]);
  const handleConfirm = useCallback(async () => {
    if (!confirmOpen) return;
    if (await saveRows(localChanges, othersToConfirm)) setConfirmFor(null);
  }, [confirmOpen, localChanges, othersToConfirm, saveRows]);

  /**
   * After scanning the cards: the scanned students are present and, when the
   * teacher asks for it, the others are absent; a status set by hand (late,
   * excused) stays. Saved at once, with any other unsaved change.
   */
  const handleScanDone = useCallback(
    async (scannedIds: string[], markRestAbsent: boolean) => {
      const rows = (session?.attendances ?? []).map((a) => ({
        studentId: a.studentId,
        hasCard: !!a.student.username,
        status: getEffectiveStatus(a.studentId, a.status),
      }));
      const scanned = { ...localChanges, ...attendanceAfterScan(rows, scannedIds, markRestAbsent) };
      const changes = { ...scanned };
      // Every scanned student shown present is sent as present (another device
      // may have saved them otherwise); one marked late or excused by hand is
      // confirmed as it stands. The others are saved only when the teacher
      // marked them (absent, or by hand), so a partial scan confirms nobody it
      // didn't see.
      const shown = new Map(rows.map((r) => [r.studentId, r.status]));
      for (const id of scannedIds) {
        if (!(id in changes) && shown.get(id) === AttendanceStatus.PRESENT) changes[id] = AttendanceStatus.PRESENT;
      }
      // On failure the scan's marks come back (not the "present" it only meant
      // to send again), with any mark made meanwhile
      if (!(await saveRows(changes, scannedIds, localChanges))) {
        setLocalChanges((current) => {
          const next = { ...scanned };
          for (const [id, status] of Object.entries(current)) if (localChanges[id] !== status) next[id] = status;
          return next;
        });
      }
    },
    [localChanges, session?.attendances, getEffectiveStatus, saveRows],
  );

  // Calculate stats
  const stats = useMemo(() => {
    if (!session?.attendances)
      return { total: 0, present: 0, absent: 0, late: 0 };

    const attendances = session.attendances.map((a) => ({
      ...a,
      status: getEffectiveStatus(a.studentId, a.status),
    }));

    return {
      total: attendances.length,
      present: attendances.filter((a) => a.status === AttendanceStatus.PRESENT)
        .length,
      absent: attendances.filter((a) => a.status === AttendanceStatus.ABSENT)
        .length,
      late: attendances.filter((a) => a.status === AttendanceStatus.LATE)
        .length,
    };
  }, [session?.attendances, getEffectiveStatus]);

  // Loading state
  if (profileLoading || sessionLoading) {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <Skeleton className="h-8 w-48" />
        <div className="grid grid-cols-2 gap-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Skeleton key={i} className="h-16" />
          ))}
        </div>
      </div>
    );
  }

  // No circle assigned
  if (!circleId) {
    return (
      <div className="p-4 md:p-6">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Users className="w-12 h-12 text-muted-foreground mb-4" />
            <h2 className="text-xl font-semibold mb-2">
              {t("noCircleAssigned")}
            </h2>
            <p className="text-muted-foreground">{t("noCircleAssignedDesc")}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Error state
  if (isError) {
    return (
      <div className="p-4 md:p-6">
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <AlertCircle className="w-12 h-12 text-destructive mb-4" />
            <h2 className="text-xl font-semibold mb-2">{tCommon("error")}</h2>
            <p className="text-muted-foreground mb-4">{tCommon("error")}</p>
            <Button onClick={() => refetch()} variant="outline">
              <RefreshCw className="w-4 h-4 me-2" />
              {tCommon("retry")}
            </Button>
            <CircleSwitcher className="mt-4" disabled={hasChanges} value={circleId} />
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6 pb-24">
      {/* Header */}
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">
            {session
              ? format.dateTime(new Date(session.date), {
                  weekday: "long",
                  day: "numeric",
                  month: "short",
                })
              : t("todaySession")}
          </h1>
          <p className="text-muted-foreground">{session?.circle?.name ?? circleName}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <CircleGoalSheet circleId={circleId} />
          <RestDaysSheet circleId={circleId} />
          <CircleSwitcher disabled={hasChanges} value={circleId} />
        </div>
      </div>

      <InstallAppCard className="mb-4" />

      <PreviousDayCard circleId={circleId} className="mb-4" />

      {isRestToday(restDays) && (
        <div className="mb-4 flex items-center gap-2 rounded-lg border border-info/30 bg-info/10 p-3 text-sm font-medium text-info">
          <Coffee className="h-4 w-4 shrink-0" />
          {tRest("todayRest")}
        </div>
      )}

      {/* Start Session Card */}
      {!session && !sessionLoading && circleId && (
        <Card className="bg-primary/5 border-primary/20 border-dashed mb-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-primary">
              <Clock className="h-5 w-5" />
              {tSession("title")}
            </CardTitle>
            <CardContent className="p-0 pt-2">
              <p className="text-muted-foreground">
                {tSession("startSessionDesc")}
              </p>
            </CardContent>
          </CardHeader>
          <CardFooter>
            <Button
              onClick={handleStartSession}
              disabled={startSessionMutation.isPending}
              className="w-full sm:w-auto gap-2"
            >
              {startSessionMutation.isPending ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  {tCommon("loading")}
                </>
              ) : (
                <>
                  <PlayCircle className="h-4 w-4" />
                  {tSession("startAction")}
                </>
              )}
            </Button>
          </CardFooter>
        </Card>
      )}

      {/* Attendance by scanning the students' cards (an extra way) */}
      {session && session.attendances.length > 0 && (
        <div className="mb-4 flex justify-end">
          <QrAttendanceScanner
            students={session.attendances.map((a) => ({
              id: a.studentId,
              name: a.student.name,
              username: a.student.username,
              status: getEffectiveStatus(a.studentId, a.status),
            }))}
            onDone={handleScanDone}
            saving={updateMutation.isPending}
          />
        </div>
      )}

      {/* Stats Cards - Only show if session exists */}
      {session && (
        <div className="grid grid-cols-2 gap-4 mb-6">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t("totalStudents")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats.total}</div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                {t("present")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-600">
                {stats.present}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Attendance List */}
      <div className="space-y-2">
        {session?.attendances.map((attendance) => {
          const effectiveStatus = getEffectiveStatus(
            attendance.studentId,
            attendance.status,
          );
          const config = getStatusConfig(effectiveStatus);
          const hasChange = localChanges[attendance.studentId] !== undefined;

          return (
            <StudentActionSheet
              key={attendance.id}
              student={attendance.student}
              sessionId={session.id}
              circleId={circleId}
              plan={plans?.[attendance.studentId]}
            >
              <Card
                className={`transition-all cursor-pointer hover:shadow-md ${hasChange ? "ring-2 ring-primary" : ""}`}
              >
                <CardContent className="p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    {/* Avatar - Links to student profile */}
                    {/* <Link
                      href={`/students/${attendance.student.id}`}
                      onClick={(e) => e.stopPropagation()}
                    > */}
                    <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-semibold hover:bg-primary/20 transition-colors">
                      {getInitials(attendance.student.name)}
                    </div>
                    {/* </Link> */}
                    {/* Name - Links to student profile */}
                    <div className="min-w-0">
                      {/* <Link
                        href={`/students/${attendance.student.id}`}
                        className="font-medium truncate hover:text-primary hover:underline block"
                        onClick={(e) => e.stopPropagation()}
                      > */}
                      <p className="font-medium truncate">{attendance.student.name}</p>
                      {/* </Link> */}
                      <PlanLines
                        today={plans?.[attendance.studentId]}
                        compact
                        showEmpty={false}
                        className="mt-1"
                      />
                    </div>
                  </div>

                  {/* Status Badge Button */}
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`min-w-[100px] h-11 ${config.bgColor} ${config.color}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleStatus(attendance.studentId, effectiveStatus);
                    }}
                  >
                    {config.icon}
                    <span className="ms-2">{config.label}</span>
                  </Button>
                </CardContent>
              </Card>
            </StudentActionSheet>
          );
        })}
      </div>

      {/* Empty state - Only if session exists but somehow no students, OR if no session but not circle error */}
      {session && session.attendances.length === 0 && (
        <Card>
          <CardContent className="py-12 text-center">
            <Users className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
            <p className="text-muted-foreground">{tCommon("noData")}</p>
          </CardContent>
        </Card>
      )}

      {/* Floating Save Button; with nothing changed, it confirms the rows nobody saved yet (everyone came) */}
      {(hasChanges || (session?.status === "OPEN" && unsavedIds.length > 0)) && (
        <div className="fixed bottom-20 md:bottom-6 left-0 right-0 flex justify-center z-50 px-4">
          <Button
            size="lg"
            onClick={hasChanges ? handleSave : () => setConfirmFor(session?.id ?? null)}
            disabled={updateMutation.isPending}
            className="shadow-lg min-w-[200px]"
          >
            {updateMutation.isPending ? (
              <>
                <RefreshCw className="w-4 h-4 me-2 animate-spin" />
                {tCommon("saving")}
              </>
            ) : (
              <>
                <Save className="w-4 h-4 me-2" />
                {hasChanges ? (
                  <>
                    {t("saveChanges")} (<span dir="ltr">{Object.keys(localChanges).length}</span>)
                  </>
                ) : (
                  t("confirmAttendance")
                )}
              </>
            )}
          </Button>
        </div>
      )}
      <ConfirmationDialog
        open={confirmOpen}
        onOpenChange={(open) => !open && setConfirmFor(null)}
        title={t("confirmAttendanceTitle")}
        description={t("confirmAttendanceText", { count: othersToConfirm.length })}
        confirmLabel={t("confirmAttendance")}
        isPending={updateMutation.isPending}
        closeOnConfirm={false}
        onConfirm={handleConfirm}
      />
    </div>
  );
}
