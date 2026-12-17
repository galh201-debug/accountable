// `npm run dev:fake`: the app with a stand-in Supabase, a stand-in OpenRouter and a throwaway database,
// for looking at it without anyone's password or key (the ui-check agent uses it). Sign in as
// ada@example.com with made-up-password. Nothing here touches your data, your Supabase project or a
// real model: the Copilot gives the end-to-end tests' scripted replies.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SUPABASE_PORT = "54329";
const OPENROUTER_PORT = "54330";

const env = {
  ...process.env,
  ACCOUNTABLE_TESTING: "1", // the settings file is never read
  ACCOUNTABLE_DB: join(mkdtempSync(join(tmpdir(), "accountable-fake-")), "fake.db"),
  DATABASE_URL: "",
  SUPABASE_URL: `http://127.0.0.1:${SUPABASE_PORT}`,
  SUPABASE_PUBLISHABLE_KEY: "made-up-publishable-key",
  FAKE_SUPABASE_PORT: SUPABASE_PORT,
  OPENROUTER_API_KEY: "made-up-openrouter-key",
  OPENROUTER_MODEL: "",
  OPENROUTER_BASE_URL: `http://127.0.0.1:${OPENROUTER_PORT}`,
  FAKE_OPENROUTER_PORT: OPENROUTER_PORT,
};

const commands = [
  "node e2e/fake-supabase.mjs",
  "node e2e/fake-openrouter.mjs",
  "npm run dev:backend",
  "npm run dev:frontend",
];
const children = commands.map((command) => spawn(command, { env, stdio: "inherit", shell: true }));

// When one stops, stop them all.
for (const child of children) {
  child.on("exit", (code) => {
    for (const other of children) other.kill();
    process.exitCode ||= code ?? 1;
  });
}
