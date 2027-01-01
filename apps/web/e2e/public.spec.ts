import { expect, test } from "@playwright/test";

import { ar, RUN, shot, watchForErrors } from "./helpers";

test("the login page is in Arabic, right to left, and links to mosque sign-up", async ({ page }) => {
  const problems = watchForErrors(page);
  await page.goto("/ar/login");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByText(ar.Auth.registerMosque)).toBeVisible();
  await shot(page, "01-login");
  expect(problems).toEqual([]);
});

test("a mosque signs up from the web and sees that it waits for approval", async ({ page }) => {
  const problems = watchForErrors(page);
  await page.goto("/ar/register-mosque");
  await shot(page, "02-register-mosque-form");
  await page.locator("#mosqueName").fill(`جامع التجربة ${RUN}`);
  await page.locator("#adminName").fill("مدير التجربة");
  await page.locator("#email").fill(`browser-test-${RUN}@halaqat.test`);
  await page.locator("#phoneNumber").fill("0999111222");
  await page.locator("#password").fill("browser-pass-1");
  await page.getByRole("button", { name: ar.MosqueSignup.submit }).click();
  await expect(page.getByText(ar.MosqueSignup.sentTitle)).toBeVisible();
  await shot(page, "03-register-mosque-sent");
  expect(problems).toEqual([]);
});

test("the QR link fills the student's username on the student login page", async ({ page }) => {
  await page.goto("/ar/student-login?u=ahmad.test");
  await expect(page.locator("#username")).toHaveValue("ahmad.test");
  await shot(page, "04-student-login-from-qr");
});

test("a wrong address shows the app's own page in Arabic, with a way home", async ({ page }) => {
  await page.goto("/ar/this-page-does-not-exist");
  await expect(page.getByRole("heading", { name: ar.Common.pageNotFound })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await shot(page, "01b-page-not-found");
  await page.getByRole("link", { name: ar.Common.goHome }).click();
  await expect(page).not.toHaveURL(/this-page-does-not-exist/);
});
