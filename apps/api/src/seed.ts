/**
 * Database Seeder
 *
 * Comprehensive seed script that creates test data for development.
 * Includes: Mosque, Users (all roles), Circles, Students, Sessions, Exams,
 * four weeks of history (attendance, recitations, points, XP, leagues) and a
 * second mosque (see seed-demo-history.ts).
 *
 * Usage: pnpm run seed
 *
 * Note: Surahs and PointRules are seeded automatically on app bootstrap.
 */

import "./common/utils/utc-clock";
import { Gender, UserRole, SessionStatus, ExamStatus, seasonEndOf, seasonsOverlap } from "@halaqat/types";
import "dotenv/config";
import * as bcrypt from "bcrypt";
import { DataSource } from "typeorm";

import { addDays, mosqueMidnight, mosqueToday, weekStartOf } from "./common/utils/mosque-day";
import { closeScriptApp, openScriptApp, printError } from "./common/utils/script-context";
import { MemoryService } from "./memory/memory.service";
import { applyMosqueDefaults, ensurePlatformDefaults } from "./mosques/mosque-defaults";
import {
  DEMO_PARENT_CODE,
  SECOND_MOSQUE_ID,
  seedFourWeeksOfHistory,
  seedMemorizationPlans,
  seedParentLinks,
  seedSecondMosque,
} from "./seed-demo-history";

// Test data constants
const TEST_PASSWORD = "password123";
const MOSQUE_ID = "00000000-0000-4000-a000-000000000001";

async function seed() {
  console.log("🌱 Starting database seeding...\n");

  // Create NestJS application context
  const app = await openScriptApp();
  const dataSource = app.get(DataSource);

  try {
    // Hash password once for all users
    const hashedPassword = await bcrypt.hash(TEST_PASSWORD, 10);

    // ========================================
    // 1. Create Mosque
    // ========================================
    console.log("📍 Creating mosque...");
    await dataSource.query(
      `
      INSERT INTO "mosque" (id, name, code, created_at, updated_at)
      VALUES ($1, $2, $3, NOW(), NOW())
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name
    `,
      [MOSQUE_ID, "مسجد النور - Al-Noor Mosque", "NOOR24"],
    );
    console.log("   ✓ Mosque created\n");

    // ========================================
    // 2. Create Users (one for each role)
    // ========================================
    console.log("👥 Creating users...");

    const users = [
      {
        id: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",
        email: "admin@halaqat.test",
        fullName: "أحمد المدير - Admin Ahmed",
        phoneNumber: "+1111111111",
        role: UserRole.ADMIN,
      },
      {
        id: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",
        email: "teacher@halaqat.test",
        fullName: "محمد المعلم - Teacher Mohammed",
        phoneNumber: "+2222222222",
        role: UserRole.TEACHER,
      },
      {
        id: "cccccccc-cccc-4ccc-cccc-cccccccccccc",
        email: "teacher2@halaqat.test",
        fullName: "علي المعلم - Teacher Ali",
        phoneNumber: "+3333333333",
        role: UserRole.TEACHER,
      },
      {
        id: "dddddddd-dddd-4ddd-dddd-dddddddddddd",
        email: "examiner@halaqat.test",
        fullName: "خالد الممتحن - Examiner Khaled",
        phoneNumber: "+4444444444",
        role: UserRole.EXAMINER,
      },
      {
        id: "eeeeeeee-eeee-4eee-eeee-eeeeeeeeeeee",
        email: "supervisor@halaqat.test",
        fullName: "عمر المشرف - Supervisor Omar",
        phoneNumber: "+5555555555",
        role: UserRole.SUPERVISOR,
      },
    ];

    for (const user of users) {
      await dataSource.query(
        `
        INSERT INTO "user" (id, email, password, full_name, phone_number, role, mosque_id, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
        ON CONFLICT (email) DO UPDATE SET
          full_name = EXCLUDED.full_name,
          role = EXCLUDED.role,
          mosque_id = EXCLUDED.mosque_id
      `,
        [
          user.id,
          user.email,
          hashedPassword,
          user.fullName,
          user.phoneNumber,
          user.role,
          MOSQUE_ID,
        ],
      );
      console.log(`   ✓ ${user.role}: ${user.email}`);
    }
    // The demo admin also runs the platform (approves mosques that sign up),
    // but never on a production database, where its password is public
    if (process.env.NODE_ENV !== "production") {
      await dataSource.query(`UPDATE "user" SET is_platform_owner = true WHERE email = 'admin@halaqat.test'`);
    }
    console.log("");

    // ========================================
    // 3. Create Circles
    // ========================================
    console.log("📚 Creating circles...");

    const circles = [
      {
        id: "11111111-2222-4333-a444-555555555555",
        name: "حلقة أبو بكر الصديق",
        description: "حلقة للمبتدئين",
        location: "القاعة الرئيسية",
        gender: Gender.MALE,
        teacherId: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb", // Teacher Mohammed
      },
      {
        id: "22222222-3333-4444-a555-666666666666",
        name: "حلقة عمر بن الخطاب",
        description: "حلقة للمتقدمين",
        location: "الجناح الشرقي",
        gender: Gender.MALE,
        teacherId: "cccccccc-cccc-4ccc-cccc-cccccccccccc", // Teacher Ali
      },
      {
        id: "33333333-4444-4555-a666-777777777777",
        name: "حلقة خديجة بنت خويلد",
        description: "حلقة البنات",
        location: "قسم النساء",
        gender: Gender.FEMALE,
        teacherId: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb", // Teacher Mohammed
      },
    ];

    for (const circle of circles) {
      await dataSource.query(
        `
        INSERT INTO "circle" (id, name, description, location, gender, teacher_id, mosque_id, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          teacher_id = EXCLUDED.teacher_id,
          mosque_id = EXCLUDED.mosque_id
      `,
        [
          circle.id,
          circle.name,
          circle.description,
          circle.location,
          circle.gender,
          circle.teacherId,
          MOSQUE_ID,
        ],
      );
      console.log(`   ✓ ${circle.name}`);
    }
    console.log("");

    // ========================================
    // 4. Create Students
    // ========================================
    console.log("🎓 Creating students...");

    const students = [
      // Circle 1 students
      {
        id: "f1111111-1111-4111-a111-111111111111",
        name: "يوسف أحمد",
        phone: "+1001001001",
        circleId: circles[0]!.id,
        guardianName: "أحمد محمد",
        guardianPhone: "+1001001000",
      },
      {
        id: "f2222222-2222-4222-a222-222222222222",
        name: "عبدالله علي",
        phone: "+1002002002",
        circleId: circles[0]!.id,
        guardianName: "علي حسن",
        guardianPhone: "+1002002000",
      },
      {
        id: "f3333333-3333-4333-a333-333333333333",
        name: "محمد خالد",
        phone: "+1003003003",
        circleId: circles[0]!.id,
        guardianName: "خالد سعيد",
        guardianPhone: "+1003003000",
      },
      {
        id: "f4444444-4444-4444-a444-444444444444",
        name: "إبراهيم عمر",
        phone: "+1004004004",
        circleId: circles[0]!.id,
        guardianName: "عمر فتحي",
        guardianPhone: "+1004004000",
      },
      {
        id: "f5555555-5555-4555-a555-555555555555",
        name: "أحمد ياسر",
        phone: "+1005005005",
        circleId: circles[0]!.id,
        guardianName: "ياسر محمود",
        guardianPhone: "+1005005000",
      },
      // Circle 2 students
      {
        id: "f6666666-6666-4666-a666-666666666666",
        name: "عمر حسام",
        phone: "+2001001001",
        circleId: circles[1]!.id,
        guardianName: "حسام الدين",
        guardianPhone: "+2001001000",
      },
      {
        id: "f7777777-7777-4777-a777-777777777777",
        name: "زيد كريم",
        phone: "+2002002002",
        circleId: circles[1]!.id,
        guardianName: "كريم أحمد",
        guardianPhone: "+2002002000",
      },
      {
        id: "f8888888-8888-4888-a888-888888888888",
        name: "حمزة سامي",
        phone: "+2003003003",
        circleId: circles[1]!.id,
        guardianName: "سامي علي",
        guardianPhone: "+2003003000",
      },
      // Circle 3 students (female)
      {
        id: "f9999999-9999-4999-a999-999999999999",
        name: "فاطمة محمد",
        phone: "+3001001001",
        circleId: circles[2]!.id,
        guardianName: "محمد علي",
        guardianPhone: "+3001001000",
      },
      {
        id: "fa111111-1111-4111-a111-111111111111",
        name: "مريم أحمد",
        phone: "+3002002002",
        circleId: circles[2]!.id,
        guardianName: "أحمد سعيد",
        guardianPhone: "+3002002000",
      },
      {
        id: "fb222222-2222-4222-a222-222222222222",
        name: "عائشة خالد",
        phone: "+3003003003",
        circleId: circles[2]!.id,
        guardianName: "خالد محمود",
        guardianPhone: "+3003003000",
      },
    ];

    for (const student of students) {
      await dataSource.query(
        `
        INSERT INTO "student" (id, name, phone, circle_id, mosque_id, guardian_name, guardian_phone, total_points, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW(), NOW())
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          circle_id = EXCLUDED.circle_id,
          mosque_id = EXCLUDED.mosque_id
      `,
        [
          student.id,
          student.name,
          student.phone,
          student.circleId,
          MOSQUE_ID,
          student.guardianName,
          student.guardianPhone,
          Math.floor(Math.random() * 100),
        ],
      );
      console.log(`   ✓ ${student.name}`);
    }
    console.log("");

    // ========================================
    // 5. Create Today's Sessions
    // ========================================
    console.log("📅 Creating sessions...");

    // The mosque's today, as the app opens its sessions
    const today = await mosqueMidnight(dataSource.manager, MOSQUE_ID);

    for (const circle of circles) {
      // Use proper UUID
      const sessionId = crypto.randomUUID();
      await dataSource.query(
        `
        INSERT INTO "session" (id, date, status, circle_id, mosque_id, created_at, updated_at)
        SELECT $1, $2, $3, $4, $5, NOW(), NOW()
        WHERE NOT EXISTS (SELECT 1 FROM "session" WHERE circle_id = $4 AND date = $2 AND deleted_at IS NULL)
      `,
        [sessionId, today, SessionStatus.OPEN, circle.id, MOSQUE_ID],
      );
      console.log(`   ✓ Session for ${circle.name}`);
    }
    console.log("");

    // ========================================
    // 6. Create Sample Exams
    // ========================================
    console.log("📝 Creating sample exams...");

    for (const student of students) {
        // Create 1-3 exams per student
        const examCount = Math.floor(Math.random() * 3) + 1;
        
        for (let i = 1; i <= examCount; i++) {
            const examId = crypto.randomUUID();
            const juzNumber = Math.floor(Math.random() * 5) + 26; // Juz 26-30
            const passed = Math.random() > 0.3; // 70% pass rate
            
            // Score calculations
            const currentScore = passed ? 85 + Math.floor(Math.random() * 15) : 60 + Math.floor(Math.random() * 15);
            const cumulativeScore = passed ? 80 + Math.floor(Math.random() * 20) : 50 + Math.floor(Math.random() * 20);
            const finalScore = (currentScore + cumulativeScore) / 2;
            
            await dataSource.query(
                `
                INSERT INTO "exam" (
                    id, student_id, examiner_id, date, 
                    juz_number, attempt_number,
                    current_part_score, cumulative_score, final_score,
                    passed, tested_parts,
                    status, mosque_id, created_at, updated_at
                )
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), NOW())
                ON CONFLICT DO NOTHING
            `,
                [
                    examId,
                    student.id,
                    "dddddddd-dddd-4ddd-dddd-dddddddddddd", // Examiner
                    new Date(today.getTime() - i * 86400000), // Previous days
                    juzNumber,
                    1, // attempt
                    currentScore,
                    cumulativeScore,
                    finalScore,
                    passed,
                    [juzNumber, juzNumber > 1 ? juzNumber - 1 : 30], // Tested parts (current + prev)
                    ExamStatus.COMPLETED,
                    MOSQUE_ID,
                ],
            );
            console.log(`   ✓ Exam for ${student.name} - Juz ${juzNumber} (${passed ? 'Passed' : 'Failed'})`);
        }
    }
    console.log("");

    // ========================================
    // 7-8. Platform defaults: quests, milestones, achievements, league tiers
    // ========================================
    console.log("🎮 Ensuring platform defaults (quests, milestones, achievements, league tiers)...");
    await ensurePlatformDefaults(dataSource.manager);
    console.log("   ✓ Platform defaults\n");

    // ========================================
    // 9. Store Items
    // ========================================
    console.log("🛍️ Seeding store items...");

    // Use static UUIDs for store items so they don't multiply on re-seed
    const storeItems = [
      { id: "s2222222-2222-4222-a222-222222222222", name: "Gold Frame", nameAr: "إطار ذهبي", type: "AVATAR_FRAME", xpCost: 500, rewardValue: "gold", icon: "🖼️", minLevel: 5, maxPerStudent: 1 },
      { id: "s3333333-3333-4333-a333-333333333333", name: "Emerald Frame", nameAr: "إطار زمردي", type: "AVATAR_FRAME", xpCost: 750, rewardValue: "emerald", icon: "💚", minLevel: 7, maxPerStudent: 1 },
      { id: "s4444444-4444-4444-a444-444444444444", name: "Scholar Title", nameAr: "لقب العالم", type: "TITLE", xpCost: 300, rewardValue: "العالم", icon: "⭐", minLevel: 5, maxPerStudent: 1 },
      { id: "s5555555-5555-4555-a555-555555555555", name: "XP Boost", nameAr: "تعزيز النقاط", type: "DOUBLE_XP", xpCost: 400, rewardValue: "100", icon: "⚡", minLevel: 1, maxPerStudent: null },
    ];

    for (const item of storeItems) {
      const itemId = item.id.replace('s', '9');
      await dataSource.query(
        `
        INSERT INTO "store_item" (id, name, name_ar, type, xp_cost, reward_value, icon, min_level, max_per_student, mosque_id, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
        ON CONFLICT (id) DO UPDATE SET
          name = EXCLUDED.name,
          name_ar = EXCLUDED.name_ar,
          type = EXCLUDED.type,
          xp_cost = EXCLUDED.xp_cost,
          reward_value = EXCLUDED.reward_value,
          icon = EXCLUDED.icon,
          min_level = EXCLUDED.min_level,
          max_per_student = EXCLUDED.max_per_student
      `,
        [itemId, item.name, item.nameAr, item.type, item.xpCost, item.rewardValue, item.icon, item.minLevel, item.maxPerStudent, MOSQUE_ID],
      );
      console.log(`   ✓ Store Item: ${item.nameAr}`);
    }
    console.log("");

    // ========================================
    // 10. A goal for the first circle: review pages together
    // ========================================
    // Two weeks back to two weeks ahead, so the demo circle has a running goal
    // with some progress from the demo history
    const goalStart = new Date(today.getTime() - 14 * 86400000).toISOString().slice(0, 10);
    const goalEnd = new Date(today.getTime() + 14 * 86400000).toISOString().slice(0, 10);
    await dataSource.query(
      `INSERT INTO "circle_challenge" (id, circle_id, mosque_id, metric, target, weekly_cap, start_date, end_date, reward)
       VALUES ($1, $2, $3, 'REVIEW_PAGES', 120, 10, $4, $5, $6)
       ON CONFLICT (id) DO UPDATE SET start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, deleted_at = NULL`,
      ["c2222222-2222-4222-a222-222222222222", circles[0]!.id, MOSQUE_ID, goalStart, goalEnd, "رحلة جماعية إلى الحديقة"],
    );
    console.log("   ✓ Circle goal: review 120 pages together\n");

    // ========================================
    // 10b. Seasons (ADR 0003): one that ended, one running, the next one
    // ========================================
    // The running one started two Saturdays ago, inside the demo history; the
    // ended one holds the history's earlier weeks, so the archive shows it
    const thisWeek = weekStartOf(await mosqueToday(dataSource.manager, MOSQUE_ID));
    const runningStart = addDays(thisWeek, -14);
    const seasons: Array<[string, string, string, string]> = [
      ["d3333333-3333-4333-a333-333333333331", "موسم البداية", "ثمانية أسابيع بدأنا فيها معاً، وكل صفحة فيها خطوة.", addDays(runningStart, -56)],
      ["d3333333-3333-4333-a333-333333333332", "موسم الهمّة", "ثمانية أسابيع نراجع فيها ما حفظناه ونثبّته، وكل يوم حضور يُحسب.", runningStart],
      ["d3333333-3333-4333-a333-333333333333", "الموسم القادم", "موسم جديد نبدأ فيه كلنا من أول الدوري.", addDays(runningStart, 56)],
    ];
    // Every season the mosque has (a removed one too, so it stays removed), read again after each insert
    const existing = async (): Promise<Array<{ id: string; day: string; deleted: boolean }>> =>
      dataSource.query(
        `SELECT id, to_char(starts_on, 'YYYY-MM-DD') AS day, deleted_at IS NOT NULL AS deleted FROM season WHERE mosque_id = $1`,
        [MOSQUE_ID],
      );
    for (const [id, name, story, startsOn] of seasons) {
      const others = (await existing()).filter((other) => other.id !== id && !other.deleted);
      // A season the mosque set keeps its weeks; a demo season that would share them is left out.
      // Seeded once: a season that started keeps its dates, and one removed stays removed
      if (others.some((other) => seasonsOverlap(other.day, startsOn))) continue;
      await dataSource.query(
        `INSERT INTO "season" (id, mosque_id, name, story, starts_on, ends_on)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING`,
        [id, MOSQUE_ID, name, story, startsOn, seasonEndOf(startsOn)],
      );
    }
    console.log("   ✓ Seasons: one ended, one running, the next one\n");

    // ========================================
    // 11. Starter defaults (point rules; the store is already seeded above)
    // ========================================
    await dataSource.transaction((manager) => applyMosqueDefaults(manager, MOSQUE_ID));
    console.log("   ✓ Mosque starter defaults\n");

    // ========================================
    // 12. Four weeks of history and a second mosque
    // ========================================
    console.log("🗓️ Seeding four weeks of history...");
    await seedSecondMosque(dataSource, hashedPassword);
    for (const [mosqueId, seedNumber] of [[MOSQUE_ID, 24], [SECOND_MOSQUE_ID, 7]] as const) {
      const added = await seedFourWeeksOfHistory(dataSource, mosqueId, seedNumber);
      console.log(`   ${added ? "✓" : "↷ already there for"} ${mosqueId}`);
      const plans = await seedMemorizationPlans(dataSource, mosqueId);
      console.log(`   ✓ ${plans} memorization plans for ${mosqueId}`);
      const links = await seedParentLinks(dataSource, mosqueId);
      console.log(`   ✓ ${links} parent links (code ${DEMO_PARENT_CODE}) for ${mosqueId}`);
    }
    // How well each page is held, from all the recitations above
    const withMemory = await app.get(MemoryService).rebuildAll();
    console.log(`   ✓ Page stability for ${withMemory} students`);
    console.log("");

    // ========================================
    // Summary
    // ========================================
    console.log("═══════════════════════════════════════════");
    console.log("✅ Database seeding completed successfully!");
    console.log("═══════════════════════════════════════════\n");
    console.log("📋 Test Credentials (password for all: password123):\n");
    console.log("   ADMIN:      admin@halaqat.test (also the platform owner)");
    console.log("   TEACHER:    teacher@halaqat.test");
    console.log("   TEACHER 2:  teacher2@halaqat.test");
    console.log("   EXAMINER:   examiner@halaqat.test");
    console.log("   SUPERVISOR: supervisor@halaqat.test");
    console.log("\n   Mosque Code: NOOR24");
    console.log("\n   Second mosque (مسجد الرحمة, code RAHMA2):");
    console.log("   ADMIN:      admin2@halaqat.test");
    console.log("   TEACHER:    teacher3@halaqat.test\n");
  } finally {
    await closeScriptApp(app);
  }
}

// Run seeder
seed()
  // (a failed close has set the exit code: the script then ends on its own,
  // or by closeScriptApp's timer, so a late close failure can still print)
  .then(() => {
    if (!process.exitCode) process.exit(0);
  })
  .catch((error) => {
    console.error("❌ Seeding failed:");
    printError(error);
    process.exit(1);
  });
