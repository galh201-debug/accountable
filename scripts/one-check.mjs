// Runs a check while holding a lock, so two checks never run at once: they would share the coverage folders
// (`frontend/coverage`, `.coverage`) and the end-to-end ports, and spoil each other's results.
//
//   node scripts/one-check.mjs "<command>"
//
// If another check holds the lock, this one waits for it. With ACCOUNTABLE_SKIP_IF_BUSY=1 (the Stop hook sets
// it) it exits with BUSY instead. A command run inside a check (`npm test` inside `npm run check`) sees the
// lock is already its own and just runs. A lock left by a check that no longer runs is taken over.
import { spawn, execFileSync } from "node:child_process";
import { closeSync, openSync, readFileSync, unlinkSync, writeSync } from "node:fs";
import { resolve } from "node:path";

const BUSY = 75; // the Stop hook reads this exit code as "skipped"
const OWNER = "ACCOUNTABLE_CHECK_LOCK";
const WAIT_MS = 3000;

// Anything after the command (`npm run test:e2e -- tests/copilot.spec.ts`) goes on to it.
const [base, ...extra] = process.argv.slice(2);
const command = [base, ...extra.map((arg) => JSON.stringify(arg))].join(" ");
if (!base) {
  console.error('Usage: node scripts/one-check.mjs "<command>"');
  process.exit(2);
}

const lockPath = resolve(
  execFileSync("git", ["rev-parse", "--git-path", "check-running.lock"], { encoding: "utf8" }).trim(),
);

/** Whether a process with this id is still running. */
function alive(pid) {
  try {
    process.kill(pid, 0); // signal 0 only asks; it stops nothing
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

/** The lock's holder, or null when the lock is free (a holder that has stopped doesn't count). */
function holder() {
  try {
    const held = JSON.parse(readFileSync(lockPath, "utf8"));
    return alive(held.pid) ? held : null;
  } catch {
    return null;
  }
}

function tryLock() {
  try {
    const fd = openSync(lockPath, "wx");
    writeSync(fd, JSON.stringify({ pid: process.pid, command, since: new Date().toISOString() }));
    closeSync(fd);
    return true;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    if (holder()) return false;
    unlinkSync(lockPath); // left by a check that no longer runs
    return tryLock();
  }
}

const unlock = () => {
  try {
    if (JSON.parse(readFileSync(lockPath, "utf8")).pid === process.pid) unlinkSync(lockPath);
  } catch {
    // already gone
  }
};

async function lock() {
  let told = false;
  while (!tryLock()) {
    const held = holder();
    if (process.env.ACCOUNTABLE_SKIP_IF_BUSY) {
      console.log(`Skipped: another check is running (${held?.command ?? "unknown"}).`);
      process.exit(BUSY);
    }
    if (!told) console.log(`Another check is running (${held?.command}, since ${held?.since}). Waiting for it.`);
    told = true;
    await new Promise((done) => setTimeout(done, WAIT_MS));
  }
}

function run(env) {
  const child = spawn(command, { stdio: "inherit", shell: true, env });
  child.on("exit", (code, signal) => {
    unlock();
    process.exit(code ?? (signal ? 1 : 0));
  });
}

if (process.env[OWNER]) {
  run(process.env); // inside a check that holds the lock already
} else {
  await lock();
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    process.on(signal, () => {
      unlock();
      process.exit(1);
    });
  }
  run({ ...process.env, [OWNER]: String(process.pid) });
}
