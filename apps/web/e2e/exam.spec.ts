import { expect, test } from "@playwright/test";

import { ar, DEMO_STUDENT_ID, shot, staffLogin, watchForErrors } from "./helpers";
import { MUSHAF_CACHE } from "../src/services/qurani.service";


test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("an examiner asks on the weakest pages, marks a mistake on the mushaf, and the server scores it", async ({ page }) => {
  const problems = watchForErrors(page);
  await staffLogin(page, "examiner@halaqat.test");
  await page.goto(`/ar/exams/${DEMO_STUDENT_ID}/session`);
  await page.getByRole("button", { name: ar.ExamLab.juzLabel.replace("{juz}", "30") }).first().click();
  await page.getByRole("button", { name: ar.ExamLab.start }).click();
  await expect(page.getByText(ar.ExamLab.weakestTitle)).toBeVisible();
  await shot(page, "60-exam-questions");

  // Each tap on a weak page fills the next question
  const weakPage = page.getByText(ar.ExamLab.weakestTitle).locator("..").getByRole("button").first();
  for (let i = 0; i < 3; i++) await weakPage.click();

  await page.getByRole("button", { name: ar.ExamLab.markOnMushaf }).first().click();
  const word = page.locator("[data-location]").first();
  await expect(word).toBeVisible({ timeout: 20_000 });
  await word.click();
  await expect(page.locator("[data-mistake-type]").first()).toBeVisible();
  await shot(page, "61-exam-mark-mushaf");
  // The page shown is kept in the browser's cache, so the Mushaf opens again on a weak connection (ADR 0005)
  expect(await page.evaluate(async (name) => ((await caches.has(name)) ? (await (await caches.open(name)).keys()).length : 0), MUSHAF_CACHE)).toBeGreaterThan(0);
  await page.getByRole("button", { name: ar.ExamLab.doneMarking }).click();

  await page.getByRole("button", { name: ar.ExamLab.send }).click();
  await expect(page.getByText(ar.ExamLab.scoredByServer)).toBeVisible();
  await shot(page, "62-exam-result");
  expect(problems).toEqual([]);
});

test("the admin sets the mosque's exam rules in settings", async ({ page }) => {
  const problems = watchForErrors(page);
  await staffLogin(page, "admin@halaqat.test");
  await page.goto("/ar/admin/settings");
  await expect(page.getByText(ar.ExamRules.title)).toBeVisible();
  await page.getByText(ar.ExamRules.title).scrollIntoViewIfNeeded();
  await shot(page, "63-admin-exam-rules");
  expect(problems).toEqual([]);
});

test("the admin sees the recall aim in settings, 90% by default", async ({ page }) => {
  const problems = watchForErrors(page);
  await staffLogin(page, "admin@halaqat.test");
  await page.goto("/ar/admin/settings");
  await expect(page.getByLabel(ar.Settings.recallAim)).toHaveValue("90");
  await shot(page, "64-admin-recall-aim");
  expect(problems).toEqual([]);
});
