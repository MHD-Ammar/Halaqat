import { REWARD_FIELD_LIMITS as LIMITS } from "@halaqat/types";
import { expect, test } from "@playwright/test";


import { API, apiToken, ar, en, DEMO_STUDENT_ID, RUN, shot, staffLogin, watchForErrors } from "./helpers";

/** A store item the seed adds to the demo mosque, on sale (found by its name) */
const SEEDED_ITEM_NAME = "لقب العالم";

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

  test("adds a staff account and a circle with that teacher, and has no delete on their own row", async ({ page }) => {
    const problems = watchForErrors(page);
    const teacherName = `معلم المتصفح ${RUN}`;
    const circleName = `حلقة المتصفح ${RUN}`;
    await staffLogin(page, "admin@halaqat.test");

    // A new staff account, a teacher
    await page.goto("/ar/admin/users");
    await page.getByRole("button", { name: ar.Admin.addUser }).click();
    const userForm = page.getByRole("dialog");
    await userForm.getByLabel(ar.Admin.name).fill(teacherName);
    await userForm.getByLabel(ar.Admin.email).fill(`browser-teacher-${RUN}@halaqat.test`);
    await userForm.getByLabel(ar.Admin.phone).fill("0999 555 666");
    await userForm.getByLabel(ar.Admin.password).fill("secret123");
    await userForm.getByRole("combobox", { name: ar.Admin.role }).click();
    await page.getByRole("option", { name: ar.Roles.TEACHER }).click();
    await shot(page, "12b-admin-new-staff");
    await userForm.getByRole("button", { name: ar.Admin.addUser }).click();
    await expect(page.getByRole("cell", { name: teacherName })).toBeVisible();
    // The admin can't remove their own account: no delete on their row
    const ownRow = page.getByRole("row").filter({ hasText: "admin@halaqat.test" });
    await expect(ownRow.getByRole("button", { name: ar.Admin.deleteUser })).toHaveCount(0);

    // A new circle with that teacher (the teacher list fills in)
    await page.goto("/ar/circles");
    await page.getByRole("button", { name: ar.Circles.newCircleBtn }).first().click();
    const circleForm = page.getByRole("dialog");
    await circleForm.getByLabel(ar.Circles.nameLabel).fill(circleName);
    await circleForm.getByRole("combobox", { name: ar.Circles.teacherLabel }).click();
    await page.getByRole("option", { name: teacherName }).click();
    await circleForm.getByRole("combobox", { name: ar.Circles.genderLabel }).click();
    await page.getByRole("option", { name: ar.Circles.male }).click();
    await shot(page, "12c-admin-new-circle");
    await circleForm.getByRole("button", { name: ar.Circles.createCircle }).click();
    await expect(page.getByRole("link", { name: circleName })).toBeVisible();
    await shot(page, "12d-admin-circles");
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

  test.describe("the gift and store forms", () => {
    const giftName = `هدية المتصفح ${RUN}`;

    // Puts the demo data back even after a timeout, so a retry or a later run starts the same
    test.afterEach(async ({ request }) => {
      // (one more try at signing in, so a passing hiccup doesn't leave the data changed)
      const token = await apiToken(request, "admin@halaqat.test").catch(() => apiToken(request, "admin@halaqat.test"));
      const auth = { headers: { authorization: `Bearer ${token}` } };
      // (every step runs; each is checked softly, so one failure doesn't leave the rest)
      const items: unknown = await (await request.get(`${API}/gamification/admin/store-items`, auth)).json().catch(() => null);
      const seeded = Array.isArray(items) ? (items as { id: string; nameAr: string }[]).find((one) => one.nameAr === SEEDED_ITEM_NAME) : undefined;
      expect.soft(seeded, "the seeded item is found for the cleanup").toBeTruthy();
      if (seeded) {
        const back = await request.put(`${API}/gamification/admin/store-items/${seeded.id}/active`, { ...auth, data: { isActive: true } });
        expect.soft(back.ok(), "the seeded item is back on sale").toBeTruthy();
      }
      const list = await request.get(`${API}/gamification/admin/milestones`, auth);
      const gifts: unknown = list.ok() ? await list.json() : null;
      expect.soft(Array.isArray(gifts), "the gifts are read as a list for the cleanup").toBeTruthy();
      const added = Array.isArray(gifts) ? (gifts as { id: string; title: string }[]).filter((one) => one.title === giftName) : [];
      for (const one of added) {
        expect.soft((await request.delete(`${API}/gamification/admin/milestones/${one.id}`, auth)).ok(), "the added gift is removed").toBeTruthy();
      }
    });

    test("sets up a level gift and a store item, and the forms name their limits", async ({ page }) => {
      const problems = watchForErrors(page);
      const g = ar.GamificationHub;
      await staffLogin(page, "admin@halaqat.test");
      await page.goto("/ar/admin/gamification");
      // A gift past the highest level says the limit; a frame gift picks a frame by name
      await page.getByRole("tab", { name: g.tabs.milestones }).click();
      await page.getByRole("button", { name: g.milestones.createBtn }).click();
      const gift = page.getByRole("dialog");
      await gift.getByLabel(g.milestones.form.targetLevel).fill(String(LIMITS.giftLevel + 1));
      await gift.getByLabel(g.milestones.form.title).fill(giftName);
      await gift.getByLabel(g.milestones.form.rewardType).click();
      await page.getByRole("option", { name: g.milestones.types.AVATAR_FRAME }).click();
      await gift.getByLabel(g.milestones.form.rewardValue).click();
      await page.getByRole("option", { name: ar.AvatarFrames.gold }).click();
      await gift.getByRole("button", { name: g.milestones.form.create }).click();
      await expect(gift.getByText(ar.Validation.levelMax.replace("{level}", String(LIMITS.giftLevel)))).toBeVisible();
      await shot(page, "16-admin-gift-form-limit");
      await gift.getByLabel(g.milestones.form.targetLevel).fill(String(Math.min(95, LIMITS.giftLevel)));
      await gift.getByRole("button", { name: g.milestones.form.create }).click();
      await expect(page.getByText(g.milestones.toast.created).first()).toBeVisible();
      await expect(page.getByRole("cell", { name: giftName }).first()).toBeVisible();
      await shot(page, "16b-admin-gift-added");
      // A store name too short says how long a name is
      await page.getByRole("tab", { name: g.tabs.store }).click();
      await page.getByRole("button", { name: g.store.createBtn }).click();
      const item = page.getByRole("dialog");
      await item.getByLabel(g.store.form.nameAr).fill("ق".repeat(LIMITS.itemNameMin - 1));
      await item.getByLabel(g.store.form.nameEn).fill("Pen");
      await item.getByRole("button", { name: g.store.form.create }).click();
      const nameLength = ar.Validation.nameLength.replace("{min}", String(LIMITS.itemNameMin)).replace("{text}", String(LIMITS.text));
      await expect(item.getByText(nameLength)).toBeVisible();
      await shot(page, "17-admin-store-form-limit");
      await item.getByRole("button", { name: g.store.form.cancel }).click();
      await expect(item).toBeHidden();
      // The on-sale switch of a seeded item sets what it shows (each change waits for the server)
      const onSale = page.getByRole("switch", { name: g.store.rowActions.onSale.replace("{name}", SEEDED_ITEM_NAME) });
      // (any answer is taken, so a refusal fails here with its reason rather than a timeout)
      const tap = async () => {
        const [response] = await Promise.all([page.waitForResponse((answer) => /\/store-items\/[^/]+\/active$/.test(answer.url()) && answer.request().method() === "PUT"), onSale.click()]);
        expect(response.ok(), await response.text()).toBeTruthy();
      };
      await expect(onSale).toBeChecked();
      await tap();
      await expect(onSale).not.toBeChecked();
      await shot(page, "17b-admin-store-switch");
      await tap();
      await expect(onSale).toBeChecked();
      expect(problems).toEqual([]);
    });
  });

  test.describe("the seasons", () => {
    const seasonName = `موسم المتصفح ${RUN}`;

    // Removes the season this test added, even after a timeout, so a retry starts the same
    test.afterEach(async ({ request }) => {
      const token = await apiToken(request, "admin@halaqat.test").catch(() => apiToken(request, "admin@halaqat.test"));
      const auth = { headers: { authorization: `Bearer ${token}` } };
      const list = await request.get(`${API}/seasons`, auth);
      const seasons: unknown = list.ok() ? ((await list.json()) as { seasons?: unknown }).seasons : null;
      expect.soft(Array.isArray(seasons), "the seasons are read as a list for the cleanup").toBeTruthy();
      const added = Array.isArray(seasons) ? (seasons as { id: string; name: string }[]).filter((one) => one.name === seasonName) : [];
      for (const one of added) {
        expect.soft((await request.delete(`${API}/seasons/${one.id}`, auth)).ok(), "the added season is removed").toBeTruthy();
      }
    });

    test("sets up a season of 8 weeks from a free Saturday", async ({ page }) => {
      const problems = watchForErrors(page);
      const s = ar.Seasons;
      await staffLogin(page, "admin@halaqat.test");
      await page.goto("/ar/admin/gamification");
      await page.getByRole("tab", { name: ar.GamificationHub.tabs.seasons }).click();
      await expect(page.getByText(s.title)).toBeVisible();
      await page.getByLabel(s.nameLabel).fill(seasonName);
      await page.getByLabel(s.storyLabel).fill("ثمانية أسابيع نختم فيها جزءاً معاً.");
      // The first free Saturday is picked, and the end is shown
      await expect(page.getByText(/^وينتهي يوم الجمعة /)).toBeVisible();
      await page.getByRole("button", { name: s.add }).click();
      await expect(page.getByText(s.added).first()).toBeVisible();
      await expect(page.getByText(seasonName)).toBeVisible();
      await shot(page, "18-admin-seasons");
      expect(problems).toEqual([]);
    });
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

test.describe("admin on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("reaches every admin page from the bottom bar, the last ones under More", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "admin@halaqat.test");
    const bar = page.locator("nav.fixed.bottom-0");
    await expect(bar.getByRole("link", { name: ar.Nav.overview })).toBeVisible();
    await bar.getByRole("button", { name: ar.Nav.more }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("link", { name: ar.Nav.gamification })).toBeVisible();
    await expect(sheet.getByRole("link", { name: ar.Nav.mosqueRequests })).toBeVisible();
    await shot(page, "12e-admin-phone-more");
    await sheet.getByRole("link", { name: ar.Nav.gamification }).click();
    await expect(page).toHaveURL(/\/admin\/gamification/);
    await expect(sheet).toBeHidden();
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

  test("rewards a student from the sheet and takes it back with undo", async ({ page }) => {
    const problems = watchForErrors(page);
    await staffLogin(page, "teacher@halaqat.test");
    await page.goto("/ar/my-circle");
    const start = page.getByRole("button", { name: ar.DailySession.startAction });
    if (await start.isVisible().catch(() => false)) await start.click();
    await page.getByText(`${ar.Plan.lesson}:`).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("tab", { name: ar.StudentAction.rewardsTab.title }).click();
    // A reward with a set number of points (not a custom amount, not a deduction)
    const reward = sheet.getByRole("button", { name: /\+\d+/ }).first();
    await expect(reward).toBeVisible();
    await shot(page, "24b-teacher-rewards");
    await reward.click();
    await expect(page.getByText(ar.StudentAction.rewardsTab.awarded).first()).toBeVisible();
    await page.getByRole("button", { name: ar.Common.undo }).first().click();
    await expect(page.getByText(ar.StudentAction.rewardsTab.undoSuccess).first()).toBeVisible();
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
    // Saved: the day isn't asked about again (the answer waited for is the reloaded page's own:
    // one the old page was still asking for is dropped with it)
    await page.reload({ waitUntil: "commit" });
    const asked = await page.waitForResponse((r) => r.url().includes("/sessions/previous-unsaved"));
    expect(asked.ok()).toBe(true);
    expect(await asked.text()).toBe("");
    await expect(title).toBeHidden();
    expect(problems).toEqual([]);
  });

  test("opens the circle's page from the phone's copy when the connection drops", async ({ page, context }) => {
    await staffLogin(page, "teacher@halaqat.test");
    await page.goto("/ar/my-circle");
    const worker = await page.evaluate(() =>
      Promise.race([
        navigator.serviceWorker.ready.then((ready) => ready.active?.scriptURL ?? ""),
        new Promise<string>((resolve) => setTimeout(() => resolve(""), 10_000)),
      ]),
    );
    // (only a built app keeps pages: the check is for `pnpm build && pnpm start`, as in CI)
    test.skip(!worker.includes("build="), "the web app runs in development, where nothing is kept");
    // (the first visit came before the service worker: this one is kept, and the copy says when)
    const reloadedAt = Date.now();
    await page.reload();
    const keptAt = () =>
      page.evaluate(async () => {
        const name = (await caches.keys()).find((n) => n.startsWith("halaqat-pages-"));
        const kept = name ? await (await caches.open(name)).match(`${location.origin}/ar/my-circle`) : undefined;
        return Number(kept?.headers.get("x-halaqat-kept-at") ?? 0);
      });
    await expect.poll(keptAt).toBeGreaterThanOrEqual(reloadedAt);
    await context.setOffline(true);
    try {
      // (with nothing kept, the browser's own "no connection" page would make this reload fail)
      const reloaded = await page.reload();
      // (the copy kept since this visit opened, not the network's answer)
      expect(Number(reloaded?.headers()["x-halaqat-kept-at"] ?? 0)).toBeGreaterThanOrEqual(reloadedAt);
      await expect(page).toHaveURL(/\/ar\/my-circle/);
      await shot(page, "53-teacher-page-without-connection");
    } finally {
      await context.setOffline(false);
    }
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
