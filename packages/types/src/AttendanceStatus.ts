/**
 * Attendance Status Enum
 *
 * Status options for student attendance records.
 */

export enum AttendanceStatus {
  PRESENT = "PRESENT",
  ABSENT = "ABSENT",
  LATE = "LATE",
  EXCUSED = "EXCUSED",
}

/**
 * Type guard to check if a value is a valid AttendanceStatus
 */
export function isAttendanceStatus(value: unknown): value is AttendanceStatus {
  return (
    typeof value === "string" &&
    Object.values(AttendanceStatus).includes(value as AttendanceStatus)
  );
}

/** A student in a session, as attendance by scanning cards sees them */
export interface ScanAttendanceRow {
  studentId: string;
  /** Has a username, so a card can exist for them; a student without one is never marked absent by a scan */
  hasCard: boolean;
  /** Status now, as the session screen shows it */
  status: AttendanceStatus;
}

/**
 * What saving after scanning the cards changes: a scanned student who is
 * absent becomes present, and, when the teacher asks for it, a present
 * student with a username who wasn't scanned becomes absent. The app can't
 * tell who has a printed card, so the teacher turns that off when some
 * students have none; a student with no username is never marked absent.
 * Late or excused (set by hand) stay as they are.
 */
export function attendanceAfterScan(
  rows: readonly ScanAttendanceRow[],
  scannedIds: readonly string[],
  markRestAbsent: boolean,
): Record<string, AttendanceStatus> {
  const scanned = new Set(scannedIds);
  const changes: Record<string, AttendanceStatus> = {};
  for (const row of rows) {
    if (scanned.has(row.studentId) && row.status === AttendanceStatus.ABSENT) {
      changes[row.studentId] = AttendanceStatus.PRESENT;
    } else if (markRestAbsent && row.hasCard && !scanned.has(row.studentId) && row.status === AttendanceStatus.PRESENT) {
      changes[row.studentId] = AttendanceStatus.ABSENT;
    }
  }
  return changes;
}
