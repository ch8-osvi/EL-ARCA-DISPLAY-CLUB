import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./scripts/e2e",
  timeout: 60000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["json", { outputFile: "test-results/results.json" }]],
  outputDir: "test-results/artifacts",
  use: {
    baseURL: "http://localhost:3102",
    browserName: "chromium",
    channel: process.env.CI ? undefined : "chrome",
    headless: true,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: "node scripts/verify-admin-ui-server.cjs",
    url: "http://localhost:3102/__audit_ready",
    timeout: 120000,
    reuseExistingServer: false,
  },
  globalTeardown: "./scripts/e2e/teardown.cjs",
});
