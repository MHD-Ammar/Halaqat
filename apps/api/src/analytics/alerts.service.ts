import { AttendanceStatus, RecitationQuality } from "@halaqat/types";
import { Injectable } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";

import { Alert, NO_RECITATION_DAYS, studentAlerts } from "./alert-rules";
import { mosqueToday } from "../common/utils/mosque-day";
import { Student } from "../students/entities/student.entity";

export interface StudentAlerts {
  studentId: string;
  studentName: string;
  circleId: string;
  circleName: string;
  alerts: Alert[];
}

/** Grades and attendance looked at per student */
const RECENT_SITTINGS = 6;
/** How far back absences count: older ones are history, not a warning */
const RECENT_MARK_DAYS = 28;
const RECENT_MARKS = 5;

/**
 * The mosque's early warning list for the supervisor: students in a circle
 * now who missed two sessions in a row, haven't recited for ten days while
 * their circle meets, or whose grades fell. Worked out from attendance and
 * recitations each time, so nothing is stored.
 */
@Injectable()
export class AlertsService {
  constructor(
    @InjectRepository(Student)
    private readonly studentRepo: Repository<Student>,
  ) {}

  async forMosque(mosqueId: string): Promise<StudentAlerts[]> {
    const manager = this.studentRepo.manager;
    const today = await mosqueToday(manager, mosqueId);

    const students: Array<{ id: string; name: string; circleId: string; circleName: string; joined: string | null; circleMeets: boolean }> =
      await manager.query(
        `SELECT st.id, st.name, c.id AS "circleId", c.name AS "circleName",
                -- Joined = the first session they came to in this circle (an imported student waits for it)
                (SELECT to_char(min(s.date), 'YYYY-MM-DD') FROM attendance a
                   JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
                  WHERE a.student_id = st.id AND a.deleted_at IS NULL AND s.circle_id = c.id
                    AND a.status IN ('${AttendanceStatus.PRESENT}', '${AttendanceStatus.LATE}')) AS joined,
                EXISTS (SELECT 1 FROM session s WHERE s.circle_id = c.id AND s.deleted_at IS NULL
                          AND s.date BETWEEN $2::date - ${NO_RECITATION_DAYS} AND $2::date) AS "circleMeets"
           FROM student st JOIN circle c ON c.id = st.circle_id AND c.deleted_at IS NULL
          WHERE st.mosque_id = $1 AND st.deleted_at IS NULL`,
        [mosqueId, today],
      );
    if (students.length === 0) return [];

    // The latest attendance of each student in their circle now, over the last four weeks;
    // excused sessions and rest days are no absence
    const marks: Array<{ studentId: string; status: AttendanceStatus }> = await manager.query(
      `SELECT "studentId", status FROM (
         SELECT a.student_id AS "studentId", a.status,
                row_number() OVER (PARTITION BY a.student_id ORDER BY s.date DESC, s.created_at DESC) AS rn
           FROM attendance a JOIN session s ON s.id = a.session_id AND s.deleted_at IS NULL
           JOIN student st ON st.id = a.student_id AND st.circle_id = s.circle_id
          WHERE a.mosque_id = $1 AND a.deleted_at IS NULL AND a.status <> '${AttendanceStatus.EXCUSED}'
            AND s.date BETWEEN $2::date - ${RECENT_MARK_DAYS} AND $2::date
            AND NOT EXISTS (SELECT 1 FROM circle_rest_day rd WHERE rd.circle_id = s.circle_id
                              AND rd.deleted_at IS NULL AND s.date BETWEEN rd.start_date AND rd.end_date)
       ) m WHERE rn <= ${RECENT_MARKS} ORDER BY "studentId", rn`,
      [mosqueId, today],
    );

    // One row per sitting (session) in the circle they are in now, with its pages' grades: a long session is one grade
    const recitations: Array<{ studentId: string; day: string; qualities: RecitationQuality[] }> = await manager.query(
      `SELECT "studentId", day, qualities FROM (
         SELECT r.student_id AS "studentId", to_char(s.date, 'YYYY-MM-DD') AS day,
                array_agg(r.quality::text) AS qualities,
                row_number() OVER (PARTITION BY r.student_id ORDER BY s.date DESC, max(r.created_at) DESC) AS rn
           FROM recitation r JOIN session s ON s.id = r.session_id AND s.deleted_at IS NULL
           JOIN student st ON st.id = r.student_id AND st.circle_id = s.circle_id
          WHERE r.mosque_id = $1 AND r.deleted_at IS NULL
          GROUP BY r.student_id, s.id, s.date
       ) g WHERE rn <= ${RECENT_SITTINGS} ORDER BY "studentId", rn`,
      [mosqueId],
    );

    const attendedBy = new Map<string, boolean[]>();
    for (const m of marks) {
      const list = attendedBy.get(m.studentId) ?? [];
      list.push(m.status === AttendanceStatus.PRESENT || m.status === AttendanceStatus.LATE);
      attendedBy.set(m.studentId, list);
    }
    const gradesBy = new Map<string, { day: string; qualities: RecitationQuality[] }[]>();
    for (const r of recitations) {
      const list = gradesBy.get(r.studentId) ?? [];
      list.push(r);
      gradesBy.set(r.studentId, list);
    }

    const result: StudentAlerts[] = [];
    for (const st of students) {
      const grades = gradesBy.get(st.id) ?? [];
      const alerts = studentAlerts(
        {
          attended: attendedBy.get(st.id) ?? [],
          lastRecitation: grades[0]?.day ?? null,
          joined: st.joined,
          circleMeets: st.circleMeets,
          sittings: grades.map((g) => g.qualities),
        },
        today,
      );
      if (alerts.length) result.push({ studentId: st.id, studentName: st.name, circleId: st.circleId, circleName: st.circleName, alerts });
    }
    // The most alerts first, then by name
    return result.sort((a, b) => b.alerts.length - a.alerts.length || a.studentName.localeCompare(b.studentName, "ar"));
  }
}
