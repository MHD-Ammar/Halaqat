import { expect, test } from "@playwright/test";

import { API, apiToken, ar, DEMO_STUDENT_ID, shot, staffLogin, watchForErrors } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("a parent opens the weekly report with the code, and the phone remembers it", async ({ page, request }) => {
  const problems = watchForErrors(page);
  const token = await apiToken(request, "teacher@halaqat.test");
  const link = await (
    await request.post(`${API}/parent-access/student/${DEMO_STUDENT_ID}`, { headers: { authorization: `Bearer ${token}` } })
  ).json();

  await page.goto(`/ar/parent/${link.token}`);
  await expect(page.getByText(ar.ParentReport.enterCode)).toBeVisible();
  await shot(page, "50-parent-enter-code");

  await page.getByLabel(ar.ParentReport.code).fill("000000");
  await page.getByRole("button", { name: ar.ParentReport.open }).click();
  await expect(page.getByText("الرمز غير صحيح")).toBeVisible();

  await page.getByLabel(ar.ParentReport.code).fill(link.code);
  await page.getByRole("button", { name: ar.ParentReport.open }).click();
  await expect(page.getByText(ar.ParentReport.thisWeek, { exact: true })).toBeVisible();
  // The week in a few words: days kept, one strength (when there is one), one step
  await expect(page.getByText(ar.ParentReport.week.title)).toBeVisible();
  await expect(page.getByText(/^خطوة للأسبوع القادم:/)).toBeVisible();
  await shot(page, "51-parent-report");

  // Opening the link again on this phone needs no code
  await page.reload();
  await expect(page.getByText(ar.ParentReport.thisWeek, { exact: true })).toBeVisible();
  expect(problems).toEqual([]);
});

test("the teacher sees the parents' link on the student's page", async ({ page }) => {
  const problems = watchForErrors(page);
  await staffLogin(page, "teacher@halaqat.test");
  await page.goto(`/ar/students/${DEMO_STUDENT_ID}`);
  await expect(page.getByText(ar.ParentLink.title)).toBeVisible();
  await expect(page.getByRole("button", { name: ar.ParentLink.copyLink })).toBeVisible();
  await shot(page, "52-teacher-parent-link");
  expect(problems).toEqual([]);
});
