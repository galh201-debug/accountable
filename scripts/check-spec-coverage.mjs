// Fails if a requirement ID in the spec (docs/spec.md and docs/specs/) has no test that names it.
// Tests name IDs like R-REC-2 (Python test names use R_REC_2). Run: node scripts/check-spec-coverage.mjs [--strict]
import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const strict = process.argv.includes("--strict");

// IDs that need a person to look. They are ticked by hand in docs/STATUS.md ("- [x] R-QA-3").
const MANUAL = {
  "R-DASH-7": "charts have hover details, labelled axes and readable values (visual check)",
  "R-QA-1": "light and dark mode, 1024 px and up (visual check)",
  "R-QA-3": "contrast and keyboard focus (contrast check)",
  "R-QA-5": "full walkthrough in a real browser",
};

// The spec is docs/spec.md (summary and index) plus one file per area in docs/specs/.
const specsDir = join(root, "docs/specs");
const specFiles = [
  join(root, "docs/spec.md"),
  ...(existsSync(specsDir)
    ? readdirSync(specsDir)
        .filter((name) => name.endsWith(".md"))
        .map((name) => join(specsDir, name))
    : []),
];
const specIds = specFiles.flatMap((file) =>
  [...readFileSync(file, "utf8").matchAll(/\*\*(R-[A-Z]+-\d+)\*\*/g)].map((m) => m[1]),
);

function walk(dir, accept, out = []) {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (["node_modules", ".venv", "__pycache__", "test-results"].includes(name) || name.includes(".broken")) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, accept, out);
    else if (accept(path)) out.push(path);
  }
  return out;
}

const testFiles = [
  ...walk(join(root, "backend/tests"), (p) => p.endsWith(".py")),
  ...walk(join(root, "frontend/src"), (p) => /\.test\.tsx?$/.test(p)),
  ...walk(join(root, "e2e/tests"), (p) => p.endsWith(".ts")),
];

const covered = new Map();
for (const file of testFiles) {
  for (const m of readFileSync(file, "utf8").matchAll(/R[-_][A-Z]+[-_]\d+/g)) {
    const id = m[0].replaceAll("_", "-");
    covered.set(id, (covered.get(id) ?? new Set()).add(file.replace(root, "").replaceAll("\\", "/")));
  }
}

const status = existsSync(join(root, "docs/STATUS.md")) ? readFileSync(join(root, "docs/STATUS.md"), "utf8") : "";
const missing = specIds.filter((id) => !covered.has(id) && !(id in MANUAL));
const unknown = [...covered.keys()].filter((id) => !specIds.includes(id));
const unticked = Object.keys(MANUAL).filter((id) => !new RegExp(`\\[x\\]\\s*\\**${id}\\b`, "i").test(status));

console.log(
  `${specIds.length} requirement IDs in the spec, ${specIds.length - Object.keys(MANUAL).length} automated, ${Object.keys(MANUAL).length} manual.`,
);
let failed = false;
if (missing.length) {
  failed = true;
  console.error(`\nNo test names these IDs:\n  ${missing.join("\n  ")}`);
}
if (unknown.length) {
  failed = true;
  console.error(`\nTests name IDs that are not in the spec:\n  ${unknown.join("\n  ")}`);
}
if (unticked.length) {
  const note = `\nManual checks not ticked in docs/STATUS.md yet:\n${unticked.map((id) => `  ${id}: ${MANUAL[id]}`).join("\n")}`;
  if (strict) {
    failed = true;
    console.error(note);
  } else {
    console.warn(note);
  }
}
if (failed) process.exit(1);
console.log("Every automated requirement has at least one test.");
