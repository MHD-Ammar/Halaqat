import { expect, test } from "@playwright/test";

import { API, apiToken, ar, RUN, shot, watchForErrors } from "./helpers";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test("a new teacher signs up with the mosque's code, makes a circle, adds students and gets their login cards", async ({ page, request }) => {
  const problems = watchForErrors(page);
  const token = await apiToken(request, "admin@halaqat.test");
  const mosque = await (await request.get(`${API}/mosques/my-mosque`, { headers: { authorization: `Bearer ${token}` } })).json();
  const inviteCode: string = mosque.code ?? mosque.data?.code;
  expect(inviteCode).toBeTruthy();

  await page.goto("/ar/register");
  await page.locator("#fullName").fill(`معلم جديد ${RUN}`);
  await page.locator("#email").fill(`new-teacher-${RUN}@halaqat.test`);
  await page.locator("#phoneNumber").fill("0999 111 222");
  await page.locator("#password").fill("secret123");
  await page.locator("#inviteCode").fill(inviteCode);
  await shot(page, "05-teacher-sign-up");
  await page.locator('button[type="submit"]').click();

  // Step 1: the circle
  await page.waitForURL(/setup\/welcome/);
  await page.getByPlaceholder(ar.Setup.circleNamePlaceholder).fill(`حلقة ${RUN}`);
  await shot(page, "06-teacher-setup-circle");
  await page.getByRole("button", { name: ar.Setup.continue }).click();

  // Step 2: the students, one name a line, then their login cards (shown once)
  await page.waitForURL(/setup\/students/);
  const first = `طالب أول ${RUN}`;
  await page.getByPlaceholder(ar.Setup.bulkImportPlaceholder).fill(`${first}\nطالب ثان ${RUN}`);
  await expect(page.getByText(`${ar.Setup.parsedNames} (2)`)).toBeVisible();
  await shot(page, "07-teacher-setup-students");
  await page.getByRole("button", { name: `${ar.Setup.continue} (2)` }).click();
  const cards = page.locator("#login-cards");
  await expect(cards.getByText(first)).toBeVisible();
  await shot(page, "08-teacher-setup-cards");
  await cards.getByRole("button", { name: ar.StudentImport.closeCards }).click();

  // Done: the circle is ready
  await page.waitForURL(/setup\/finish/);
  await expect(page.getByText(ar.Setup.successTitle)).toBeVisible();
  await shot(page, "09-teacher-setup-finish");
  expect(problems).toEqual([]);
});
