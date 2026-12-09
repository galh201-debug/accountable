import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

// The tests run against their own database and their own ports, so they never touch your data.
export const API_PORT = 8765;
export const WEB_PORT = 5199;
export const DB_PATH = resolve(__dirname, ".tmp", "e2e.db");

const env = {
  ACCOUNTABLE_DB: DB_PATH,
  ACCOUNTABLE_TESTING: "1",
  ACCOUNTABLE_API_PORT: String(API_PORT),
  ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
};

export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  // On GitHub (CI is set) also write an HTML report, which the workflow keeps when a run fails.
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : [["list"]],
  outputDir: "../test-results",
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    channel: "chrome", // the installed Google Chrome
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `uv run uvicorn backend.app.main:app_from_env --factory --port ${API_PORT}`,
      url: `http://127.0.0.1:${API_PORT}/api/health`,
      cwd: "..",
      env,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      // A production build keeps the tests fast and close to what a user gets.
      command: "npm run build --workspace frontend && npm run preview --workspace frontend",
      url: `http://127.0.0.1:${WEB_PORT}`,
      cwd: "..",
      env,
      reuseExistingServer: false,
      timeout: 240_000,
    },
  ],
});
