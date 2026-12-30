/**
 * Which attendance rows the teacher has saved (see Attendance.recordedAt).
 * Run the mark inside the transaction that saves the register. A recitation
 * doesn't settle a row: it shows only that its student came.
 */

import { EntityManager } from "typeorm";

/**
 * Marks the rows of the students given as saved. A row keeps the time it was
 * first saved (a later correction doesn't move it). When the circle's teacher
 * saves (`byTeacher`) on the register's own day (in the mosque's `timeZone`)
 * and a row was marked, the register's daySavedAt moves forward to this
 * save's start: rows added by then count as on the teacher's screen, later
 * ones as students who joined after. A row inserted by a register load that
 * started before this save, while it waited for the lock, counts as on the
 * screen too: the times are when each transaction started. Times are written
 * as UTC, whatever zone the connection runs in. Run it after taking the
 * session row's lock (see updateBulkAttendance). Answers how many rows were
 * saved for the first time, so a save that changed nothing checks no badge.
 */
export async function markRowsRecorded(
  manager: EntityManager,
  sessionId: string,
  studentIds: readonly string[],
  timeZone: string,
  byTeacher: boolean,
): Promise<number> {
  if (studentIds.length === 0) return 0;
  // An UPDATE answers [rows, count]: one row back for each row matched, saying
  // whether it was saved for the first time
  const [rows] = (await manager.query(
    `WITH target AS (
       SELECT id, recorded_at IS NULL AS fresh FROM attendance
        WHERE session_id = $1 AND student_id = ANY($2::uuid[]) AND deleted_at IS NULL
     )
     UPDATE attendance a SET recorded_at = COALESCE(a.recorded_at, now() AT TIME ZONE 'UTC')
       FROM target t WHERE a.id = t.id
     RETURNING t.fresh`,
    [sessionId, [...new Set(studentIds)]],
  )) as [Array<{ fresh: boolean }>, number];
  const fresh = rows.filter((row) => row.fresh).length;
  if (!byTeacher || rows.length === 0) return fresh;
  await manager.query(
    `UPDATE session SET day_saved_at = GREATEST(COALESCE(day_saved_at, now() AT TIME ZONE 'UTC'), now() AT TIME ZONE 'UTC')
      WHERE id = $1 AND now() < ((date + 1)::timestamp AT TIME ZONE $2)`,
    [sessionId, timeZone],
  );
  return fresh;
}

/**
 * An attendance row a badge may read: one the teacher saved (older history,
 * closed before rows were marked, was marked by the migration). `a` is the
 * alias of the row in the query.
 */
export function recordedRowSql(a: string): string {
  return `(${a}.recorded_at IS NOT NULL)`;
}
