import { expect, type APIRequestContext, type Page } from "@playwright/test";

import ar from "../messages/ar.json";
import en from "../messages/en.json";

export { ar, en };

/** Different on every run, so names and emails the tests add never clash with a run before */
export const RUN = process.env.RUN_ID ?? String(Date.now()).slice(-6);

export const API = process.env.API_URL ?? "http://localhost:3001/api";
export const PASSWORD = "password123";
/** A demo student in teacher@'s circle (scripts/e2e uses the same one) */
export const DEMO_STUDENT_ID = "f1111111-1111-4111-a111-111111111111";

/** Save a full-page screenshot for a person to look over. */
export async function shot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `e2e/screenshots/${name}.png`, fullPage: true });
}

/** Fail the test on any uncaught page error or a 5xx from the API. */
export function watchForErrors(page: Page): string[] {
  const problems: string[] = [];
  page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
  page.on("response", (response) => {
    if (response.status() >= 500) problems.push(`${response.status()} ${response.url()}`);
  });
  return problems;
}

/** Sign in as staff through the login form, and wait to leave the login page. */
export async function staffLogin(page: Page, email: string): Promise<void> {
  await page.goto("/ar/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(PASSWORD);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL((url) => !url.pathname.endsWith("/login"));
}

/** A staff token from the API, for setting up data a test needs. */
export async function apiToken(request: APIRequestContext, email: string): Promise<string> {
  const response = await request.post(`${API}/auth/login`, { data: { email, password: PASSWORD } });
  expect(response.ok()).toBeTruthy();
  const body = await response.json();
  return body.accessToken ?? body.access_token ?? body.token;
}

/** Sign in as the demo student through the student login page (fresh credentials from the admin) */
export async function studentLogin(page: Page, request: APIRequestContext): Promise<void> {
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
}
