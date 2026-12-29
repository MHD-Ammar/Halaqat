"use client";

/**
 * Attendance by scanning the students' cards: the teacher walks the circle and
 * the camera reads one card after another, with no tap between students. When
 * done, the scanned students are present and the other students who have a
 * card are absent; students without a card, and a status the teacher set by
 * hand (late, excused), stay as they are.
 *
 * An extra way for mosques that gave each student a card; tapping each name
 * on the session screen stays the usual way.
 */

import { AttendanceStatus, attendanceAfterScan } from "@halaqat/types";
import jsQR from "jsqr";
import { CheckCircle2, Circle, Loader2, QrCode, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";

import { isParentLink, usernameFromCard } from "./qr-scan";

export interface ScanStudent {
  id: string;
  name: string;
  username?: string | null;
  /** Status now, as the session screen shows it */
  status: AttendanceStatus;
}

interface QrAttendanceScannerProps {
  students: ScanStudent[];
  /** Called with the ids scanned when the teacher finishes, and whether the others are absent */
  onDone: (scannedIds: string[], markRestAbsent: boolean) => Promise<void> | void;
  saving?: boolean;
}

/** The same card read again within this time counts once */
const SAME_CARD_MS = 3000;

export function QrAttendanceScanner({ students, onDone, saving }: QrAttendanceScannerProps) {
  const t = useTranslations("QrAttendance");
  const [open, setOpen] = useState(false);
  const [scanned, setScanned] = useState<string[]>([]);
  const [last, setLast] = useState<{ text: string; ok: boolean } | null>(null);
  const [cameraError, setCameraError] = useState(false);
  // On by default; off when some students have no printed card, so they keep the status tapped by hand
  const [markRestAbsent, setMarkRestAbsent] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const seen = useRef(new Map<string, number>());

  const byUsername = useRef(new Map<string, ScanStudent>());
  useEffect(() => {
    byUsername.current = new Map(students.filter((s) => s.username).map((s) => [s.username as string, s]));
  }, [students]);

  const onCode = useCallback(
    (text: string) => {
      const now = Date.now();
      if (now - (seen.current.get(text) ?? 0) < SAME_CARD_MS) return;
      seen.current.set(text, now);
      // The parents' code on the same card isn't for attendance: pass over it quietly
      if (isParentLink(text)) return;
      const username = usernameFromCard(text);
      const student = username ? byUsername.current.get(username) : undefined;
      if (!student) {
        setLast({ text: t("notInCircle"), ok: false });
        return;
      }
      navigator.vibrate?.(60);
      setScanned((ids) => (ids.includes(student.id) ? ids : [...ids, student.id]));
      setLast({ text: student.name, ok: true });
    },
    [t],
  );

  // The camera runs only while the sheet is open
  useEffect(() => {
    if (!open) return;
    let stream: MediaStream | null = null;
    let frame = 0;
    let stopped = false;
    setCameraError(false);

    const tick = () => {
      if (stopped) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        // A small frame is enough for a card held in front of the camera, and keeps phones cool
        const width = 480;
        const height = Math.round((video.videoHeight / video.videoWidth) * width) || 360;
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (context) {
          context.drawImage(video, 0, 0, width, height);
          const code = jsQR(context.getImageData(0, 0, width, height).data, width, height, { inversionAttempts: "dontInvert" });
          if (code?.data) onCode(code.data);
        }
      }
      frame = requestAnimationFrame(tick);
    };

    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then((s) => {
        if (stopped) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = s;
        if (videoRef.current) {
          videoRef.current.srcObject = s;
          void videoRef.current.play();
        }
        frame = requestAnimationFrame(tick);
      })
      .catch(() => setCameraError(true));
    if (!navigator.mediaDevices) setCameraError(true);

    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [open, onCode]);

  const start = () => {
    setScanned([]);
    setLast(null);
    seen.current.clear();
    setOpen(true);
  };

  const finish = async () => {
    await onDone(scanned, markRestAbsent);
    setOpen(false);
  };

  // What saving does, by the same rule the session screen saves with
  const changes = attendanceAfterScan(
    students.map((s) => ({ studentId: s.id, hasCard: !!s.username, status: s.status })),
    scanned,
    markRestAbsent,
  );
  const willBePresent = scanned.filter(
    (id) => (changes[id] ?? students.find((s) => s.id === id)?.status) === AttendanceStatus.PRESENT,
  ).length;
  const toAbsent = Object.values(changes).filter((status) => status === AttendanceStatus.ABSENT).length;
  // Only students with a username can have a card to scan
  const scannable = students.filter((s) => s.username).length;

  return (
    <>
      <Button variant="outline" className="gap-2" onClick={start}>
        <QrCode className="h-4 w-4" />
        {t("open")}
      </Button>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="flex h-[100dvh] flex-col gap-3 p-4">
          <SheetHeader>
            <SheetTitle>{t("title")}</SheetTitle>
            <SheetDescription>{t("description")}</SheetDescription>
          </SheetHeader>

          <div className="relative overflow-hidden rounded-xl bg-foreground">
            <video ref={videoRef} className="aspect-[4/3] w-full object-cover" muted playsInline />
            <canvas ref={canvasRef} className="hidden" />
            {cameraError && (
              <p className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm text-background">
                {t("noCamera")}
              </p>
            )}
            {last && (
              <p
                className={`absolute inset-x-3 bottom-3 rounded-lg px-3 py-2 text-center font-semibold ${
                  last.ok ? "bg-success text-success-foreground" : "bg-attention text-attention-foreground"
                }`}
              >
                {last.text}
              </p>
            )}
          </div>

          <p className="text-center text-lg font-bold">{t("count", { scanned: scanned.length, total: scannable })}</p>

          <ul className="flex-1 space-y-1 overflow-y-auto text-sm">
            {students.map((s) => {
              const done = scanned.includes(s.id);
              return (
                <li key={s.id} className="flex items-center gap-2 rounded-md px-2 py-1.5">
                  {done ? <CheckCircle2 className="h-4 w-4 text-success" /> : <Circle className="h-4 w-4 text-muted-foreground" />}
                  <span className={done ? "font-medium" : "text-muted-foreground"}>{s.name}</span>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between gap-3 rounded-lg border p-3">
            <Label htmlFor="mark-rest-absent" className="text-sm leading-snug">
              {t("markRestAbsent")}
            </Label>
            <Switch id="mark-rest-absent" checked={markRestAbsent} onCheckedChange={setMarkRestAbsent} />
          </div>

          <div className="flex gap-2">
            <Button variant="outline" className="h-12" onClick={() => setOpen(false)} aria-label={t("cancel")}>
              <X className="h-4 w-4" />
            </Button>
            <Button className="h-12 flex-1" onClick={finish} disabled={saving || scanned.length === 0}>
              {saving && <Loader2 className="me-2 h-4 w-4 animate-spin" />}
              {t("finish", { present: willBePresent, absent: toAbsent })}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
