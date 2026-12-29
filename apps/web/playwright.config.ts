import { defineConfig, devices } from "@playwright/test";

/**
 * Browser tests: the real web app against the real API with the demo seed,
 * in Arabic, as each role. Each test saves screenshots to e2e/screenshots/
 * for a person to look over. Run with the API on :3001 and the web on :3000
 * (see .github/workflows/browser-check.yml), then `pnpm --filter @halaqat/web test:browser`.
 * The tests add students, rest days, a mosque request and exams, and renew the
 * demo student's password and parents' link, so locally point the API at a
 * `_test` database seeded fresh (`pnpm db:reset`), never at data you keep.
 */
// One run id for the whole run, set before any worker starts: a worker that
// restarts after a failure or for a retry must look for the same names
process.env.RUN_ID ??= String(Date.now()).slice(-6);

export default defineConfig({
  testDir: "./e2e",
  outputDir: "./e2e/results",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["html", { outputFolder: "e2e/report", open: "never" }]],
  use: {
    baseURL: process.env.WEB_URL ?? "http://localhost:3000",
    locale: "ar",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
  ],
});
