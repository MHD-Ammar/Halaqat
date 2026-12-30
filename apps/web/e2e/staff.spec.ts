import { expect, test } from "@playwright/test";

import { ar, en, DEMO_STUDENT_ID, RUN, shot, staffLogin, watchForErrors } from "./helpers";

test.describe("admin", () => {
  test("imports a class list pasted from Excel and gets login cards", async ({ page }) => {
    const problems = watchForErrors(page);
    const name = `طالب من المتصفح ${RUN}`;
    await staffLogin(page, "admin@halaqat.test");
    await page.goto("/ar/students");
    await page.getByRole("button", { name: ar.StudentImport.open }).click();
    await page.getByLabel(ar.StudentImport.circle).click();
    await page.getByRole("option").first().click();
    await page
      .getByPlaceholder(ar.StudentImport.pastePlaceholder)
      .fill(`اسم الطالب\tاسم ولي الأمر\tهاتف ولي الأمر\n${name}\tولي أمره\t0999 333 444`);
    await page.getByRole("button", { name: ar.StudentImport.readPasted }).click();
    await expect(page.getByRole("cell", { name })).toBeVisible();
    await shot(page, "10-admin-import-preview");
    await page.getByRole("button", { name: /أضف/ }).click();
    await expect(page.getByText(ar.StudentImport.passwordsOnce)).toBeVisible();
    await shot(page, "11-admin-import-done");
    await page.getByRole("button", { name: ar.StudentImport.printCards }).click();
    const cards = page.locator("#login-cards");
    await expect(cards.getByText(name)).toBeVisible();
    await expect(cards.locator("img").first()).toBeVisible();
    await shot(page, "11b-admin-login-cards");
    // The close button works (the cards aren't stuck behind the import dialog)
    await cards.getByRole("button", { name: ar.StudentImport.closeCards }).click();
    await expect(cards).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test("sees a student's memorization plan and can edit it", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "admin@halaqat.test");
    await page.goto(`/ar/students/${DEMO_STUDENT_ID}`);
    await expect(page.getByText(ar.Plan.title)).toBeVisible();
    await expect(page.getByText(`${ar.Plan.lesson}:`)).toBeVisible();
    await shot(page, "12-admin-student-plan");
    await expect(page.getByText(ar.MemoryMap.title)).toBeVisible();
    await page.getByText(ar.MemoryMap.title).scrollIntoViewIfNeeded();
    await shot(page, "12b-admin-student-memory-map");
    await page.getByRole("button", { name: ar.Plan.edit }).click();
    await expect(page.getByLabel(ar.Plan.startPage)).toHaveValue(/\d+/);
    await shot(page, "13-admin-plan-dialog");
    await page.getByRole("button", { name: ar.Common.save }).click();
    await expect(page.getByText(ar.Plan.saved).first()).toBeVisible();
    expect(problems).toEqual([]);
  });

  test("approves the mosque that signed up from the web", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "admin@halaqat.test");
    await page.goto("/ar/platform/mosque-requests");
    await expect(page.getByText(ar.MosqueRequests.title).first()).toBeVisible();
    await shot(page, "14-owner-mosque-requests");
    // The request the sign-up test sent in this run must be there to approve
    const card = page
      .locator("div", { hasText: `جامع التجربة ${RUN}` })
      .filter({ has: page.getByRole("button", { name: ar.MosqueRequests.approve }) })
      .last();
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: ar.MosqueRequests.approve }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: ar.MosqueRequests.approve }).click();
    await expect(page.getByText(ar.MosqueRequests.approved).first()).toBeVisible();
    await shot(page, "15-owner-mosque-approved");
    expect(problems).toEqual([]);
  });
});

test.describe("teacher on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("sees each student's next lesson in the session and fills it in one tap", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "teacher@halaqat.test");
    await page.goto("/ar/my-circle");
    const start = page.getByRole("button", { name: ar.DailySession.startAction });
    if (await start.isVisible().catch(() => false)) await start.click();
    await expect(page.getByText(`${ar.Plan.lesson}:`).first()).toBeVisible();
    await shot(page, "20-teacher-session-with-plan");

    await page.getByText(`${ar.Plan.lesson}:`).first().click();
    const useLesson = page.getByRole("button", { name: ar.Plan.useLesson });
    await expect(useLesson).toBeVisible();
    await shot(page, "21-teacher-student-sheet");
    await useLesson.click();
    await expect(page.locator("#startPage")).toHaveValue(/\d+/);
    await shot(page, "22-teacher-lesson-filled");
    expect(problems).toEqual([]);
  });

  test("after saving the absences, asks whether everyone else came", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "teacher@halaqat.test");
    await page.goto("/ar/my-circle");
    const start = page.getByRole("button", { name: ar.DailySession.startAction });
    if (await start.isVisible().catch(() => false)) await start.click();
    await expect(page.getByText(`${ar.Plan.lesson}:`).first()).toBeVisible();
    const confirm = page.getByRole("button", { name: ar.MyCircle.confirmAttendance });
    const patch = () => page.waitForResponse((r) => r.url().includes("/attendance") && r.request().method() === "PATCH");
    // A student's row: the innermost block holding their name and a status button
    const rowOf = (studentName: string) =>
      page
        .locator("main div", { has: page.getByText(studentName, { exact: true }) })
        .filter({ has: page.getByRole("button", { name: new RegExp(`^(${ar.MyCircle.present}|${ar.MyCircle.absent})$`) }) })
        .last();
    let marked = "";
    // A fresh seed leaves today's register unsaved; only a retry may find it confirmed already
    if (test.info().retry === 0 || (await confirm.isVisible().catch(() => false))) {
      // With nothing changed, the button offers the confirm at once
      await expect(confirm).toBeVisible();
      // The teacher marks one student absent and saves
      // (the first student still present, so a retry after a half-done try finds one)
      let name = "";
      for (const text of await page.locator("main p.font-medium.truncate").allTextContents()) {
        const present = rowOf(text.trim()).getByRole("button", { name: ar.MyCircle.present, exact: true });
        if (await present.isVisible().catch(() => false)) {
          name = text.trim();
          break;
        }
      }
      expect(name).not.toBe("");
      await rowOf(name).getByRole("button", { name: ar.MyCircle.present, exact: true }).click();
      const saved = patch();
      await page.getByRole("button", { name: new RegExp(ar.MyCircle.saveChanges) }).click();
      expect((await saved).ok()).toBe(true);
      // Right after, it asks about the others, saying how many it saves as they stand
      const dialog = page.getByRole("alertdialog");
      await expect(dialog.getByText(ar.MyCircle.confirmAttendanceTitle)).toBeVisible();
      await expect(dialog.getByText(/كما (هو|هما|هم) مسجَّل/)).toBeVisible();
      await shot(page, "48-teacher-confirm-attendance");
      const confirmed = patch();
      await dialog.getByRole("button", { name: ar.MyCircle.confirmAttendance }).click();
      expect((await confirmed).ok()).toBe(true);
      await expect(dialog).toBeHidden();
      marked = name;
    }
    // Confirmed: that student's absence stays, and the button stays gone after a reload
    await page.reload();
    await expect(page.getByText(`${ar.Plan.lesson}:`).first()).toBeVisible();
    if (marked) await expect(rowOf(marked).getByRole("button", { name: ar.MyCircle.absent, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: ar.MyCircle.confirmAttendance })).toBeHidden();
    expect(problems).toEqual([]);
  });

  test("asks about a day the teacher forgot to confirm, and can mark its absences", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "teacher@halaqat.test");
    await page.goto("/ar/my-circle");
    // The demo leaves the circle's last day open with nothing saved
    const title = page.getByText(new RegExp(ar.MyCircle.previousUnsavedTitle.split("{")[0]!.trim()));
    if (test.info().retry === 0 || (await title.isVisible().catch(() => false))) {
      await expect(title).toBeVisible();
      const card = page.locator("main div.rounded-lg", { has: title }).last();
      await shot(page, "49-teacher-forgotten-day");
      // Not everyone came: that day's students are listed to mark the absent ones
      await card.getByRole("button", { name: ar.MyCircle.previousUnsavedNo }).click();
      const row = card.locator("li").filter({ hasNotText: ar.MyCircle.previousUnsavedRecited }).first();
      await row.getByRole("button", { name: ar.MyCircle.present, exact: true }).click();
      await expect(row.getByRole("button", { name: ar.MyCircle.absent, exact: true })).toBeVisible();
      await shot(page, "50-teacher-forgotten-day-absences");
      const saved = page.waitForResponse((r) => r.url().includes("/attendance") && r.request().method() === "PATCH");
      await card.getByRole("button", { name: ar.MyCircle.previousUnsavedSave }).click();
      expect((await saved).ok()).toBe(true);
    }
    // Saved: the day isn't asked about again
    const [asked] = await Promise.all([
      page.waitForResponse((r) => r.url().includes("/sessions/previous-unsaved")),
      page.reload(),
    ]);
    expect(asked.ok()).toBe(true);
    expect(await asked.text()).toBe("");
    await expect(title).toBeHidden();
    expect(problems).toEqual([]);
  });

  test("can take attendance by scanning the students' cards", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "teacher@halaqat.test");
    await page.goto("/ar/my-circle");
    await page.getByRole("button", { name: ar.QrAttendance.open }).click();
    await expect(page.getByText(ar.QrAttendance.title)).toBeVisible();
    // The headless browser has no camera, so the sheet says how to go on
    await expect(page.getByText(ar.QrAttendance.noCamera)).toBeVisible();
    await shot(page, "23-teacher-scan-cards");
    expect(problems).toEqual([]);
  });

  test("declares a rest day for the circle", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "teacher@halaqat.test");
    await page.goto("/ar/my-circle");
    await page.getByRole("button", { name: ar.RestDays.open }).click();
    await expect(page.getByText(ar.RestDays.title)).toBeVisible();
    const reason = `امتحانات المدرسة ${RUN}`;
    // Tomorrow in the demo mosque's time zone, so today's session in the other checks isn't a rest day
    const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Damascus" });
    await page.locator("#rest-from").fill(tomorrow);
    await page.locator("#rest-to").fill(tomorrow);
    await page.getByPlaceholder(ar.RestDays.reason).fill(reason);
    await page.getByRole("button", { name: ar.RestDays.add }).click();
    await expect(page.getByText(reason)).toBeVisible();
    await shot(page, "24-teacher-rest-days");
    // Take back the one this test added, so the demo stays as it was
    const row = page
      .locator("div", { hasText: reason })
      .filter({ has: page.getByRole("button", { name: ar.RestDays.remove }) })
      .last();
    await row.getByRole("button", { name: ar.RestDays.remove }).click();
    await expect(page.getByText(reason)).toBeHidden();
    expect(problems).toEqual([]);
  });

  test("sees the circle's goal and how far the circle is", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "teacher@halaqat.test");
    await page.goto("/ar/my-circle");
    await page.getByRole("button", { name: ar.CircleGoal.open }).click();
    await expect(page.getByText(ar.CircleGoal.title)).toBeVisible();
    // The demo circle reviews 120 pages together
    await expect(page.getByText(ar.CircleGoal.goal.REVIEW_PAGES.replace("{target}", "120"))).toBeVisible();
    await shot(page, "26-teacher-circle-goal");
    expect(problems).toEqual([]);
  });

  test.describe("on an iPhone", () => {
    test.use({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" });

    test("is shown how to add the app to the home screen", async ({ page, request }) => {
      const problems = watchForErrors(page);
      // The app installs with an Arabic, right-to-left manifest and its icons
      const manifest = await (await request.get("/manifest.webmanifest")).json();
      expect(manifest).toMatchObject({ name: "حلقات", dir: "rtl", display: "standalone" });
      expect((await request.get(manifest.icons[1].src)).ok()).toBe(true);

      await staffLogin(page, "teacher@halaqat.test");
      await page.goto("/ar/my-circle");
      await page.getByRole("button", { name: ar.InstallApp.howTo }).click();
      await expect(page.getByText(ar.InstallApp.guideTitle)).toBeVisible();
      await shot(page, "25-install-on-iphone");
      expect(problems).toEqual([]);
    });
  });
});

test("the teacher's circle reads in English too", async ({ page }) => {
  const problems = watchForErrors(page);
  await staffLogin(page, "teacher@halaqat.test");
  await page.goto("/en/my-circle");
  await expect(page.getByRole("button", { name: en.RestDays.open })).toBeVisible();
  await shot(page, "27-teacher-english");
  expect(problems).toEqual([]);
});

test("a supervisor sees who needs a look first", async ({ page }) => {
  const problems = watchForErrors(page);
  await staffLogin(page, "supervisor@halaqat.test");
  await page.goto("/ar/overview");
  await expect(page.getByText(ar.Alerts.title)).toBeVisible();
  await shot(page, "31-supervisor-alerts");
  expect(problems).toEqual([]);
});

test("a supervisor reads the plan without an edit button", async ({ page }) => {
  const problems = watchForErrors(page);
  await staffLogin(page, "supervisor@halaqat.test");
  await page.goto(`/ar/students/${DEMO_STUDENT_ID}`);
  await expect(page.getByText(ar.Plan.title)).toBeVisible();
  await expect(page.getByRole("button", { name: ar.Plan.edit })).toHaveCount(0);
  await shot(page, "30-supervisor-student-plan");
  expect(problems).toEqual([]);
});
