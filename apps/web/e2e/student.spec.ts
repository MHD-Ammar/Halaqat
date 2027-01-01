import { expect, test } from "@playwright/test";

import { API, apiToken, ar, DEMO_STUDENT_ID, en, shot, studentLogin, watchForErrors } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("a student signs in and sees their next lesson and review at home", async ({ page, request }) => {
  const problems = watchForErrors(page);
  const token = await apiToken(request, "admin@halaqat.test");
  const credentials = await (
    await request.post(`${API}/students/${DEMO_STUDENT_ID}/generate-credentials`, {
      headers: { authorization: `Bearer ${token}` },
    })
  ).json();

  await page.goto(`/ar/student-login?u=${encodeURIComponent(credentials.username)}`);
  await page.locator("#password").fill(credentials.password);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(/student-portal/);
  // Three cards at most: today's wird with the week, then the stability map
  await expect(page.getByText(ar.Week.todayTitle)).toBeVisible();
  await expect(page.getByText(ar.Week.title)).toBeVisible();
  // Windows may open over the home page (a recitation's reward, last week's league result)
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    if (!(await page.getByRole("dialog").first().isVisible())) break;
  }
  await shot(page, "40-student-home");
  // The season runs as one line under the greeting, not a fourth card
  const seasonLine = page.getByRole("link", { name: new RegExp(`^${ar.Seasons.stripRunning.replace("{name}", ".+").replace("{week}", "\\d").replace("{weeks}", "8")}$`) });
  await expect(seasonLine).toBeVisible();

  // The same home in English: the menu and the cards switch language
  await page.goto("/en/student-portal");
  await expect(page.getByRole("link", { name: en.StudentNav.mushaf })).toBeVisible();
  await page.keyboard.press("Escape");
  await shot(page, "44-student-english");
  await page.goto("/ar/student-portal");
  await page.keyboard.press("Escape");

  // The stability map: Juz' Amma has memorized pages in the demo
  await expect(page.getByText(ar.MemoryMap.title)).toBeVisible();
  await page.getByRole("button", { name: /^الجزء 30:/ }).click();
  await expect(page.getByText(ar.MemoryMap.juzTitle.replace("{juz}", "30"))).toBeVisible();
  await shot(page, "41-student-memory-juz");
  await page.keyboard.press("Escape");
  // Let the juz sheet finish closing so it isn't in the next picture
  await expect(page.getByText(ar.MemoryMap.juzTitle.replace("{juz}", "30"))).toBeHidden();

  // Review at home, inside today's card: pick pages (today's due review starts picked), once a day
  // (a retry may find today's review already recorded by the first try)
  const reviewedToday = page.getByText(/^راجعت اليوم .* في البيت$/);
  // (waits for the card to show either state before choosing)
  await expect(reviewedToday.or(page.getByRole("button", { name: ar.HomeReview.open }))).toBeVisible();
  if (test.info().retry > 0 && (await reviewedToday.isVisible())) {
    await expect(reviewedToday).toBeVisible();
  } else {
    await page.getByRole("button", { name: ar.HomeReview.open }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText(ar.HomeReview.title)).toBeVisible();
    await sheet.getByRole("button", { name: ar.HomeReview.juz.replace("{juz}", "30"), exact: true }).click();
    // Pin the chip by its page number: the "not picked yet" match moves on once it's picked
    const pageNumber = (await sheet.locator('button[aria-pressed="false"]').first().textContent()) ?? "";
    const chip = sheet.getByRole("button", { name: pageNumber, exact: true }).last();
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    await shot(page, "45-student-home-review");
    await sheet.getByRole("button", { name: /^سجّل/ }).click();
    await expect(page.getByText(/^راجعت اليوم .* في البيت$/)).toBeVisible();
    await shot(page, "46-student-home-review-done");
  }

  // (the review's points can open reward windows, a new level or a badge just earned: each is
  // closed first, a little over the windows' second-tap guard apart)
  const rewardWindow = page.getByRole("dialog");
  if (await rewardWindow.first().waitFor({ state: "visible", timeout: 3000 }).then(() => true, () => false)) {
    await shot(page, "46a-student-reward-window");
    for (let tries = 0; tries < 10 && (await rewardWindow.first().isVisible()); tries++) {
      await page.keyboard.press("Escape");
      await page.waitForTimeout(600);
    }
    await expect(rewardWindow).toHaveCount(0);
  }

  // The daily reminder, at the foot of today's card: a time the student picks (ADR 0004)
  // (a browser here refuses notifications until they're allowed, as the student would allow them)
  await page.context().grantPermissions(["notifications"]);
  await page.getByRole("button", { name: ar.Reminder.openOff }).click();
  const reminder = page.getByRole("dialog");
  await expect(reminder.getByText(ar.Reminder.title)).toBeVisible();
  // (a test browser may have no push service: then the sheet says why the button waits, never a bare disabled button)
  const turnOn = reminder.getByRole("button", { name: ar.Reminder.turnOn });
  await expect(turnOn).toBeVisible();
  if (await turnOn.isDisabled()) {
    const why = [ar.Reminder.unsupported, ar.Reminder.blocked, ar.Reminder.needsInstall].map((line) => reminder.getByText(line));
    await expect(why.reduce((one, next) => one.or(next))).toBeVisible();
  }
  await shot(page, "46b-student-reminder");
  await page.keyboard.press("Escape");
  await expect(reminder).toBeHidden();

  // The third card: the goal the whole circle works toward
  const goal = page.getByText(ar.CircleGoal.myTitle);
  await goal.scrollIntoViewIfNeeded();
  await expect(goal).toBeVisible();
  await shot(page, "43-student-circle-goal");

  // The weekly league, the only ranking: the first three and the student's own place
  await page.goto("/ar/student-portal/leaderboard");
  await expect(page.getByRole("heading", { name: ar.StudentPortal.leaderboard })).toBeVisible();
  await expect(page.getByText(ar.StudentPortal.leagueWeekly)).toBeVisible();
  await shot(page, "47-student-league");

  // Everything else is one tap away, on "My achievements"
  await page.goto("/ar/student-portal/achievements");
  await expect(page.getByRole("heading", { name: ar.StudentPortal.myAchievements })).toBeVisible();
  await expect(page.getByText(ar.StudentPortal.storeBalance).first()).toBeVisible();
  await expect(page.getByText(ar.Week.comebacks)).toBeVisible();
  await shot(page, "42-student-achievements");
  // The season in full on the achievements page: its week and the student's part so far
  const season = page.getByText(ar.Seasons.soFar);
  await season.scrollIntoViewIfNeeded();
  await expect(season).toBeVisible();
  await shot(page, "42d-student-season");

  // A level gift says what it holds before the student claims it (no surprise box)
  const gifts = page.getByRole("heading", { name: ar.StudentPortal.levelGifts });
  await gifts.scrollIntoViewIfNeeded();
  const gift = page.getByTestId("level-gift").filter({ has: page.getByRole("button", { name: ar.StudentPortal.claimGift }) }).first();
  const claim = gift.getByRole("button", { name: ar.StudentPortal.claimGift });
  // (a retry may find the demo gift already claimed by the first try: its card still shows)
  // (waits for the gifts to show before choosing)
  const claimed = page.getByTestId("level-gift").getByText(ar.StudentPortal.giftClaimed).first();
  await expect(claim.or(claimed).first()).toBeVisible();
  if (test.info().retry > 0 && !(await claim.isVisible())) {
    await expect(claimed).toBeVisible();
  } else {
    await expect(claim).toBeVisible();
    // The demo gifts are extra XP: the card says how much before the claim
    await expect(gift.getByText(/^\+\d+$/)).toBeVisible();
    await expect(gift.getByText(/خبرة/)).toBeVisible();
    await shot(page, "42b-student-level-gift");
    await claim.click();
    await expect(page.getByRole("dialog").getByText(ar.StudentPortal.congratulations)).toBeVisible();
    await shot(page, "42c-student-level-gift-claimed");
  }
  expect(problems).toEqual([]);
});

test("a student buys from the store: the balance goes down and the level stays", async ({ page, request }) => {
  const problems = watchForErrors(page);
  await studentLogin(page, request);
  const token = (await page.context().cookies()).find((cookie) => cookie.name === "token")?.value;
  const dashboard = async () =>
    (await request.get(`${API}/student-portal/dashboard`, { headers: { authorization: `Bearer ${token}` } })).json();
  const before = await dashboard();

  await page.goto("/ar/student-portal/store");
  for (let i = 0; i < 3 && (await page.getByRole("dialog").first().isVisible()); i++) await page.keyboard.press("Escape");
  await expect(page.getByText(ar.Store.xpBalance.replace("{xp}", String(before.totalXp)))).toBeVisible();
  // "XP boost" costs 400 and has no limit per student
  const card = page.locator("div.rounded-2xl", { has: page.getByRole("heading", { name: "تعزيز النقاط" }) }).last();
  await card.getByRole("button", { name: ar.Store.buyNow }).click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm.getByText(ar.Store.confirmPurchase)).toBeVisible();
  await shot(page, "47b-student-store-confirm");
  await confirm.getByRole("button", { name: ar.Store.confirm }).click();
  await expect(page.getByText(ar.Store.purchaseSuccess).first()).toBeVisible();
  await expect(page.getByText(ar.Store.xpBalance.replace("{xp}", String(before.totalXp - 400)))).toBeVisible();
  await shot(page, "47c-student-store-bought");

  // The store spends the balance only: what was earned, and the level, stay
  const after = await dashboard();
  expect(after.totalXp).toBe(before.totalXp - 400);
  expect(after.earnedXp).toBe(before.earnedXp);
  expect(after.currentLevel).toBe(before.currentLevel);
  expect(problems).toEqual([]);
});
