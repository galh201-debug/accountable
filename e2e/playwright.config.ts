import { defineConfig } from "@playwright/test";
import { resolve } from "node:path";

// The tests run against their own database, their own ports, a stand-in Supabase and a stand-in OpenRouter,
// so they never touch your data or your Supabase project, and never call a real model.
export const API_PORT = 8765;
export const WEB_PORT = 5199;
export const SUPABASE_PORT = 54329;
export const SUPABASE_URL = `http://127.0.0.1:${SUPABASE_PORT}`;
export const OPENROUTER_PORT = 54330;
export const OPENROUTER_URL = `http://127.0.0.1:${OPENROUTER_PORT}`;
export const DB_PATH = resolve(__dirname, ".tmp", "e2e.db");

/** The app's settings for a test. The empty database address hides any real one in the settings file. */
export const APP_ENV = {
  ACCOUNTABLE_DB: DB_PATH,
  ACCOUNTABLE_TESTING: "1",
  DATABASE_URL: "",
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY: "made-up-publishable-key",
  OPENROUTER_API_KEY: "made-up-openrouter-key",
  OPENROUTER_MODEL: "",
  OPENROUTER_BASE_URL: `${OPENROUTER_URL}/api/v1`,
};

const env = {
  ...APP_ENV,
  ACCOUNTABLE_API_PORT: String(API_PORT),
  ACCOUNTABLE_WEB_PORT: String(WEB_PORT),
  FAKE_SUPABASE_PORT: String(SUPABASE_PORT),
  FAKE_OPENROUTER_PORT: String(OPENROUTER_PORT),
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
      command: "node e2e/fake-supabase.mjs",
      url: `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`,
      cwd: "..",
      env,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: "node e2e/fake-openrouter.mjs",
      url: `${OPENROUTER_URL}/health`,
      cwd: "..",
      env,
      reuseExistingServer: false,
      timeout: 30_000,
    },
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
