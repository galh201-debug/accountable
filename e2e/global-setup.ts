import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DB_PATH } from "./playwright.config";

// The test database lives in e2e/.tmp. Every test resets it to the sample data first (tests/fixtures.ts).
export default function globalSetup() {
  mkdirSync(dirname(DB_PATH), { recursive: true });
}
