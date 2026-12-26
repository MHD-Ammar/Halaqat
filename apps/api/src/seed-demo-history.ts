/**
 * Demo history for the seed: four weeks of real-looking activity, and a
 * second, smaller mosque to try mosque separation by hand.
 *
 * Deterministic (fixed random seed), and skipped when a mosque already has
 * past sessions, so running `pnpm seed` again doesn't double anything.
 */

import { AttendanceStatus, Gender, RecitationQuality, SessionStatus, UserRole } from "@halaqat/types";
import * as bcrypt from "bcrypt";
import { DataSource, EntityManager } from "typeorm";

import { awardXp } from "./gamification/award-xp";
import { applyMosqueDefaults } from "./mosques/mosque-defaults";
import { newLinkToken } from "./parent-access/parent-access-rules";

export const SECOND_MOSQUE_ID = "00000000-0000-4000-a000-000000000002";

const HISTORY_DAYS = 28;
const FRIDAY = 5; // no circles on Friday

const ATTENDANCE_RULE: Record<AttendanceStatus, string> = {
  [AttendanceStatus.PRESENT]: "ATTENDANCE_ON_TIME",
  [AttendanceStatus.LATE]: "ATTENDANCE_LATE",
  [AttendanceStatus.ABSENT]: "ATTENDANCE_ABSENT",
  [AttendanceStatus.EXCUSED]: "ATTENDANCE_EXCUSED",
};

/** Small seeded generator (mulberry32), so every run builds the same demo. */
function seededRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, weighted: Array<[T, number]>): T {
  const total = weighted.reduce((sum, [, w]) => sum + w, 0);
  let roll = random() * total;
  for (const [value, weight] of weighted) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return weighted[weighted.length - 1]![0];
}

function dateOnly(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Sunday of the UTC week, as the league uses. */
function utcWeekStart(date: Date): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/**
 * A second mosque with its own admin, teacher, circle and students, and the
 * same starter defaults a real new mosque gets.
 */
export async function seedSecondMosque(dataSource: DataSource, hashedPassword: string): Promise<void> {
  await dataSource.transaction(async (manager) => {
    await manager.query(
      `INSERT INTO "mosque" (id, name, code) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
      [SECOND_MOSQUE_ID, "مسجد الرحمة - Al-Rahma Mosque", "RAHMA2"],
    );

    const users = [
      { id: "aaaaaaaa-0000-4aaa-aaaa-000000000002", email: "admin2@halaqat.test", name: "خالد مدير الرحمة", phone: "+1200000001", role: UserRole.ADMIN },
      { id: "bbbbbbbb-0000-4bbb-bbbb-000000000003", email: "teacher3@halaqat.test", name: "سعيد معلم الرحمة", phone: "+1200000002", role: UserRole.TEACHER },
    ];
    for (const user of users) {
      await manager.query(
        `INSERT INTO "user" (id, email, password, full_name, phone_number, role, mosque_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role, mosque_id = EXCLUDED.mosque_id`,
        [user.id, user.email, hashedPassword, user.name, user.phone, user.role, SECOND_MOSQUE_ID],
      );
    }

    const circleId = "44444444-0000-4555-a666-000000000002";
    await manager.query(
      `INSERT INTO "circle" (id, name, description, location, gender, teacher_id, mosque_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO NOTHING`,
      [circleId, "حلقة الإمام الشافعي", "حلقة مسجد الرحمة", "المصلى", Gender.MALE, users[1]!.id, SECOND_MOSQUE_ID],
    );

    const names = ["أنس سمير", "حمزة رامي", "زيد ماهر", "مصعب وائل"];
    for (const [index, name] of names.entries()) {
      await manager.query(
        `INSERT INTO "student" (id, name, circle_id, mosque_id, guardian_name)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (id) DO NOTHING`,
        [`e2000000-0000-4000-a000-00000000000${index + 1}`, name, circleId, SECOND_MOSQUE_ID, `وليّ ${name}`],
      );
    }

    await applyMosqueDefaults(manager, SECOND_MOSQUE_ID);
  });
}

interface StudentRow {
  id: string;
  circle_id: string;
}

/**
 * Four weeks of closed sessions for every circle of the mosque: attendance,
 * recitations, their points and XP, and weekly league rows. Then each
 * student's totals, level and title are set from that history.
 */
export async function seedFourWeeksOfHistory(dataSource: DataSource, mosqueId: string, seed: number): Promise<boolean> {
  return dataSource.transaction(async (manager) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // The history is there once the mosque has closed sessions from past days.
    // An older database that only has a past "today" session (still open) gets it too.
    const [{ count }] = await manager.query(
      `SELECT count(*)::int AS count FROM "session" WHERE mosque_id = $1 AND date < $2 AND status = $3 AND deleted_at IS NULL`,
      [mosqueId, dateOnly(today), SessionStatus.CLOSED],
    );
    if (count > 0) return false;

    const random = seededRandom(seed);
    const rules = await ruleValues(manager, mosqueId);
    const surahs: Array<{ id: number; start_page: number; end_page: number }> = await manager.query(
      `SELECT id, start_page, end_page FROM "surah" WHERE type = 'QURAN' ORDER BY start_page`,
    );
    const circles: Array<{ id: string; teacher_id: string | null }> = await manager.query(
      `SELECT id, teacher_id FROM "circle" WHERE mosque_id = $1 AND deleted_at IS NULL`,
      [mosqueId],
    );
    const students: StudentRow[] = await manager.query(
      `SELECT id, circle_id FROM "student" WHERE mosque_id = $1 AND circle_id IS NOT NULL AND deleted_at IS NULL`,
      [mosqueId],
    );

    // Each student starts somewhere in the last juz and moves forward page by page
    const nextPage = new Map(students.map((s) => [s.id, 582 + Math.floor(random() * 10)]));
    const weeklyXp = new Map<string, number>(); // `${studentId}|${weekStart}`

    for (let back = HISTORY_DAYS; back >= 1; back--) {
      const day = new Date(today);
      day.setDate(day.getDate() - back);
      if (day.getDay() === FRIDAY) continue;
      const date = dateOnly(day);
      const createdAt = new Date(day);
      createdAt.setHours(17, 0, 0, 0);

      for (const circle of circles) {
        const [taken] = await manager.query(
          `SELECT 1 FROM "session" WHERE circle_id = $1 AND date = $2 AND deleted_at IS NULL`,
          [circle.id, date],
        );
        if (taken) continue; // a circle has one session a day
        const [{ id: sessionId }] = await manager.query(
          `INSERT INTO "session" (date, status, circle_id, mosque_id, created_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, $5) RETURNING id`,
          [date, SessionStatus.CLOSED, circle.id, mosqueId, createdAt],
        );

        for (const student of students.filter((s) => s.circle_id === circle.id)) {
          const status = pick(random, [
            [AttendanceStatus.PRESENT, 78],
            [AttendanceStatus.LATE, 10],
            [AttendanceStatus.ABSENT, 8],
            [AttendanceStatus.EXCUSED, 4],
          ]);
          await manager.query(
            `INSERT INTO "attendance" (status, session_id, student_id, mosque_id, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $5)`,
            [status, sessionId, student.id, mosqueId, createdAt],
          );
          await addPoints(manager, rules, ATTENDANCE_RULE[status], "ATTENDANCE", student.id, sessionId, mosqueId, createdAt);

          if (status !== AttendanceStatus.PRESENT && status !== AttendanceStatus.LATE) continue;

          // One new lesson most days, and a review now and then
          const recitations: Array<"NEW_LESSON" | "REVIEW"> = ["NEW_LESSON"];
          if (random() < 0.4) recitations.push("REVIEW");
          for (const type of recitations) {
            const quality = pick(random, [
              [RecitationQuality.EXCELLENT, 30],
              [RecitationQuality.VERY_GOOD, 35],
              [RecitationQuality.GOOD, 22],
              [RecitationQuality.ACCEPTABLE, 10],
              [RecitationQuality.POOR, 3],
            ]);
            const current = nextPage.get(student.id)!;
            const page = type === "NEW_LESSON" ? current : Math.max(582, current - 1 - Math.floor(random() * 5));
            if (type === "NEW_LESSON" && current < 604) nextPage.set(student.id, current + 1);
            const surah = surahs.find((s) => page >= s.start_page && page <= s.end_page);
            const xp = rules.get(`XP_RECITATION_${quality}`) ?? 0;
            const mistakes = quality === RecitationQuality.EXCELLENT ? 0 : Math.floor(random() * 4) + 1;

            await manager.query(
              `INSERT INTO "recitation" (type, quality, page_number, mistakes_count, student_id, session_id, surah_id,
                                         xp_awarded, reward_seen, mosque_id, created_at, updated_at)
               VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, $9, $10, $10)`,
              [type, quality, page, mistakes, student.id, sessionId, surah?.id ?? null, xp, mosqueId, createdAt],
            );
            await addPoints(manager, rules, `RECITATION_${quality}`, "RECITATION", student.id, sessionId, mosqueId, createdAt);
            await addPoints(manager, rules, "RECITATION_PAGE", "RECITATION", student.id, sessionId, mosqueId, createdAt);

            const key = `${student.id}|${utcWeekStart(day)}`;
            weeklyXp.set(key, (weeklyXp.get(key) ?? 0) + xp);
          }
        }
      }
    }

    await seedLeagueWeeks(manager, mosqueId, students, weeklyXp, utcWeekStart(today));

    // Totals follow the history: points from the point log, XP from
    // recitations and daily submissions. The XP goes through awardXp, so the
    // level, the level title and milestone unlocks follow the same rules as
    // in the app.
    const totals: Array<{ id: string; points: number; xp: number; current_xp: number }> = await manager.query(
      `SELECT s.id, s.total_xp AS current_xp,
              coalesce((SELECT sum(amount) FROM point_transaction p WHERE p.student_id = s.id), 0)::int AS points,
              (coalesce((SELECT sum(xp_awarded) FROM recitation r WHERE r.student_id = s.id), 0)
             + coalesce((SELECT sum(xp_earned) FROM daily_submission d WHERE d.student_id = s.id), 0))::int AS xp
       FROM student s WHERE s.mosque_id = $1`,
      [mosqueId],
    );
    for (const row of totals) {
      await manager.query(`UPDATE "student" SET total_points = $2 WHERE id = $1`, [row.id, row.points]);
      // Sets the XP to the history's total through awardXp, which never lowers a
      // level: on a fresh seed the level follows the history; a student who was
      // already higher (an older database) keeps their level and its rewards.
      await awardXp(manager, row.id, row.xp - row.current_xp);
    }
    return true;
  });
}

async function ruleValues(manager: EntityManager, mosqueId: string): Promise<Map<string, number>> {
  const rows: Array<{ key: string; points: number }> = await manager.query(
    `SELECT key, points FROM point_rule WHERE mosque_id = $1 AND is_active`,
    [mosqueId],
  );
  return new Map(rows.map((r) => [r.key, r.points]));
}

async function addPoints(
  manager: EntityManager,
  rules: Map<string, number>,
  ruleKey: string,
  sourceType: "ATTENDANCE" | "RECITATION",
  studentId: string,
  sessionId: string,
  mosqueId: string,
  createdAt: Date,
): Promise<void> {
  const points = rules.get(ruleKey) ?? 0;
  if (points === 0) return;
  await manager.query(
    `INSERT INTO point_transaction (amount, reason, source_type, student_id, session_id, mosque_id, created_at, updated_at)
     VALUES ($1, (SELECT description FROM point_rule WHERE mosque_id = $5 AND key = $6), $2, $3, $4, $5, $7, $7)`,
    [points, sourceType, studentId, sessionId, mosqueId, ruleKey, createdAt],
  );
}

/** League rows for the past weeks (with results) and the current week. */
async function seedLeagueWeeks(
  manager: EntityManager,
  mosqueId: string,
  students: StudentRow[],
  weeklyXp: Map<string, number>,
  currentWeek: string,
): Promise<void> {
  const tiers: Array<{ id: number; rank: number }> = await manager.query(`SELECT id, rank FROM league_tier ORDER BY rank`);
  if (tiers.length === 0) return;
  const weeks = [...new Set([...weeklyXp.keys()].map((k) => k.split("|")[1]!))].sort();
  if (!weeks.includes(currentWeek)) weeks.push(currentWeek);

  const maxRank = tiers.length;
  const rankOf = new Map(students.map((s) => [s.id, 1]));
  const tierId = (rank: number) => tiers.find((t) => t.rank === rank)?.id ?? tiers[0]!.id;

  for (const week of weeks) {
    const past = week < currentWeek;
    // Students compete with the others in the tier they started the week in;
    // a promotion or relegation takes effect from the next week.
    const startOfWeek = new Map(rankOf);
    for (const rank of [...new Set(startOfWeek.values())]) {
      const ranked = students
        .filter((s) => startOfWeek.get(s.id) === rank)
        .map((s) => ({ id: s.id, xp: weeklyXp.get(`${s.id}|${week}`) ?? 0 }))
        .sort((a, b) => b.xp - a.xp);
      for (const [index, row] of ranked.entries()) {
        let result: "promoted" | "relegated" | "stayed" | null = null;
        if (past) {
          result = "stayed";
          if (index < 3 && rank < maxRank) result = "promoted";
          else if (index >= ranked.length - 2 && ranked.length > 5 && rank > 1) result = "relegated";
        }
        await manager.query(
          `INSERT INTO student_league (student_id, tier_id, week_start, weekly_xp, final_rank, result, result_seen_at, mosque_id)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (student_id, week_start) DO NOTHING`,
          [row.id, tierId(rank), week, row.xp, past ? index + 1 : null, result, past ? new Date() : null, mosqueId],
        );
        if (result === "promoted") rankOf.set(row.id, rank + 1);
        if (result === "relegated") rankOf.set(row.id, rank - 1);
      }
    }
  }
}

/**
 * A memorization plan for every student who has none yet: forward through
 * the last juz' from the page the four weeks of history started near, one
 * new page and two pages of review a study day (Saturday to Thursday).
 */
export async function seedMemorizationPlans(dataSource: DataSource, mosqueId: string): Promise<number> {
  const rows: Array<{ id: string }> = await dataSource.query(
    `INSERT INTO "memorization_plan" (student_id, mosque_id, direction, start_page, target_page, new_pages, review_pages)
     SELECT s.id, s.mosque_id, 'forward', 582, 604, 1, 2
     FROM "student" s
     WHERE s.mosque_id = $1 AND s.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM "memorization_plan" p WHERE p.student_id = s.id AND p.deleted_at IS NULL)
     RETURNING id`,
    [mosqueId],
  );
  return rows.length;
}

/**
 * A parent link for every student who has none, with the same demo code
 * (123456) so the parent report can be tried. Only for demo data: real
 * students get a random code on their login card.
 */
export async function seedParentLinks(dataSource: DataSource, mosqueId: string): Promise<number> {
  const students: Array<{ id: string }> = await dataSource.query(
    `SELECT s.id FROM "student" s
     WHERE s.mosque_id = $1 AND s.deleted_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM "parent_access" p WHERE p.student_id = s.id AND p.deleted_at IS NULL)`,
    [mosqueId],
  );
  if (students.length === 0) return 0;
  const codeHash = await bcrypt.hash(DEMO_PARENT_CODE, 10);
  for (const student of students) {
    await dataSource.query(
      `INSERT INTO "parent_access" (student_id, mosque_id, token, code_hash) VALUES ($1, $2, $3, $4)`,
      [student.id, mosqueId, newLinkToken(), codeHash],
    );
  }
  return students.length;
}

/** The code every demo parent link opens with */
export const DEMO_PARENT_CODE = "123456";
