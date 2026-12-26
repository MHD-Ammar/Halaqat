import { expect, test } from "@playwright/test";

import { API, apiToken, ar, DEMO_STUDENT_ID, shot, watchForErrors } from "./helpers";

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
  await expect(page.getByText(ar.Plan.myTitle)).toBeVisible();
  // A welcome window may open over the home page
  await page.keyboard.press("Escape");
  await shot(page, "40-student-home-plan");

  // The stability map: Juz' Amma has memorized pages in the demo
  await expect(page.getByText(ar.MemoryMap.title)).toBeVisible();
  await page.getByRole("button", { name: /^الجزء 30:/ }).click();
  await expect(page.getByText(ar.MemoryMap.juzTitle.replace("{juz}", "30"))).toBeVisible();
  await shot(page, "41-student-memory-juz");
  expect(problems).toEqual([]);
});
