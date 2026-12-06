// gh#128, rewritten by openspec-2-compat 3.3/3.6 — which OpenSpec is installed, and does pm support it?
//
// The suite once pinned a DRIFT nudge: the project's generated skill files carried a `generatedBy` stamp, and the brief and `upgrade` told the
// user to run `openspec update` when it lagged the installed CLI, with a HOLD while a change was in flight and a tracked-or-not probe over `git
// ls-files`. On OpenSpec 2.x pm no longer reads, scans or tests git-tracking of any generated file (design D3), so all of that and the tests
// that pinned it are gone. What survives is the ONE thing pm can say without reading one: an INSTALLED major below 2 is not supported.
//
// Every test here sets PM_OPENSPEC_VERSION explicitly. It is the test seam for the installed CLI version (same shape as PM_CACHE_ROOT is for
// newestInstalledVersion), and leaving it unset would make the result depend on whether the machine running the suite happens to have
// `openspec` on PATH.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { run, runCombined, tmpRepo } from "../fixtures/functional-harness.mjs";
import { engineCode } from "../fixtures/source-code.mjs";

/** helpers.mjs's parseBrief() takes no env; this suite needs one on every call, so it composes run() directly rather than widening a helper
 *  every other suite shares. */
function parseBrief(cwd, { env } = {}) {
  const out = run(["brief"], { cwd, env });
  return out.trim() ? JSON.parse(out).hookSpecificOutput.additionalContext : "";
}

/** A repo that uses OpenSpec: an `openspec/` directory, and a managed block refreshed AFTER it exists (the block written at `init` predates
 *  the directory, so without the refresh the brief reports MISSING, gh#262, in a fixture meant to be current). */
function openspecRepo({ changes = [] } = {}) {
  const cwd = tmpRepo();
  run(["init"], { cwd });
  fs.mkdirSync(path.join(cwd, "openspec"), { recursive: true });
  fs.writeFileSync(path.join(cwd, "openspec", "config.yaml"), "schema: spec-driven\n");
  for (const id of changes) {
    fs.mkdirSync(path.join(cwd, "openspec", "changes", id), { recursive: true });
    fs.writeFileSync(path.join(cwd, "openspec", "changes", id, "tasks.md"), "- [ ] one\n");
  }
  run(["write-rules"], { cwd });
  return cwd;
}

const SUPPORT = /support OpenSpec 2\.x only/;

/** Assert the line is ABSENT for a reason, not by accident: every negative below would also pass against an engine that emits nothing at all,
 *  so each re-runs the SAME fixture with only the thing under test changed back and requires the line to appear. */
function assertAbsentThenReachable(cwd, absentEnv, reachable) {
  assert.doesNotMatch(parseBrief(cwd, { env: absentEnv }), /OpenSpec \d/);
  const brief = reachable();
  assert.match(brief, SUPPORT, "the line never appears even under the variant of this fixture that should emit it, so the absence proves nothing");
}

test("3.3: an installed OpenSpec 1.x gets one support line naming the version and OpenSpec 2.x", () => {
  const cwd = openspecRepo();
  const brief = parseBrief(cwd, { env: { PM_OPENSPEC_VERSION: "1.17.0" } });
  assert.match(brief, SUPPORT);
  assert.match(brief, /OpenSpec 1\.17\.0 is installed/);
  assert.equal(brief.split("\n").filter(l => SUPPORT.test(l)).length, 1, "exactly one line");
});

test("3.3: an installed OpenSpec 2.x is silent", () => {
  const cwd = openspecRepo();
  assertAbsentThenReachable(cwd, { PM_OPENSPEC_VERSION: "2.1.0" }, () => parseBrief(cwd, { env: { PM_OPENSPEC_VERSION: "1.17.0" } }));
  assert.doesNotMatch(parseBrief(cwd, { env: { PM_OPENSPEC_VERSION: "3.0.0" } }), SUPPORT);
});

test("3.3: an absent CLI and an unreadable version are CANNOT-TELL, never a claim", () => {
  const cwd = openspecRepo();
  // An empty PM_OPENSPEC_VERSION forces the absent branch and `unknown` the unreadable one, deterministically even on a machine that has the CLI.
  assertAbsentThenReachable(cwd, { PM_OPENSPEC_VERSION: "" }, () => parseBrief(cwd, { env: { PM_OPENSPEC_VERSION: "1.17.0" } }));
  assert.doesNotMatch(parseBrief(cwd, { env: { PM_OPENSPEC_VERSION: "unknown" } }), /OpenSpec \d|OpenSpec drift/);
});

test("3.3: no openspec/ directory means the check does not apply at all", () => {
  const cwd = openspecRepo();
  fs.rmSync(path.join(cwd, "openspec"), { recursive: true, force: true });
  assertAbsentThenReachable(cwd, { PM_OPENSPEC_VERSION: "1.17.0" }, () => {
    fs.mkdirSync(path.join(cwd, "openspec"), { recursive: true });
    return parseBrief(cwd, { env: { PM_OPENSPEC_VERSION: "1.17.0" } });
  });
});

test("3.3: with no openspec/ directory `openspec --version` is NEVER spawned (the existence check precedes the version question)", () => {
  const cwd = tmpRepo();
  run(["init"], { cwd });
  const bin = path.join(cwd, "spy-bin");   // inside tmpRepo(), which is removed at exit
  fs.mkdirSync(bin);
  const argvLog = path.join(bin, "argv.log");
  // A wrapper with no package.json beside it, so the file read cannot answer and the spawn fallback is the only way to get a version.
  fs.writeFileSync(path.join(bin, "openspec"), `#!/bin/sh\necho "$@" >> "${argvLog}"\necho 1.17.0\n`, { mode: 0o755 });
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}`, PM_OPENSPEC_VERSION: undefined };
  assert.doesNotMatch(parseBrief(cwd, { env }), /OpenSpec \d/);
  assert.equal(fs.existsSync(argvLog), false, "the binary was never run in a repo with no openspec/");
  // Non-vacuity: with the directory present the same wrapper IS spawned and the line appears.
  fs.mkdirSync(path.join(cwd, "openspec"), { recursive: true });
  run(["write-rules"], { cwd });
  assert.match(parseBrief(cwd, { env }), SUPPORT);
  assert.equal(fs.readFileSync(argvLog, "utf8").trim(), "--version");
});

test("3.3: a repo whose skills are symlinks into .agents/skills (2.x's layout) emits no drift line and makes no claim about those files", () => {
  const cwd = openspecRepo();
  const target = path.join(cwd, ".agents", "skills", "openspec-propose");
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, "SKILL.md"), "---\nname: openspec-propose\nmetadata:\n  generatedBy: \"1.6.0\"\n---\n");
  fs.mkdirSync(path.join(cwd, ".claude", "skills"), { recursive: true });
  fs.symlinkSync("../../.agents/skills/openspec-propose", path.join(cwd, ".claude", "skills", "openspec-propose"));
  for (const v of ["2.1.0", "1.17.0"]) {
    const brief = parseBrief(cwd, { env: { PM_OPENSPEC_VERSION: v } });
    assert.doesNotMatch(brief, /drift|HOLD|1\.6\.0|--dry-run/i, `brief under ${v}`);
    const out = runCombined(["upgrade"], { cwd, env: { PM_OPENSPEC_VERSION: v } });
    assert.doesNotMatch(out, /drift|HOLD|1\.6\.0|--dry-run/i, `upgrade under ${v}`);
  }
});

test("3.3: a change in flight does not change anything: there is no HOLD and no `openspec update` instruction", () => {
  const cwd = openspecRepo({ changes: ["add-widget"] });
  const brief = parseBrief(cwd, { env: { PM_OPENSPEC_VERSION: "1.17.0" } });
  assert.match(brief, SUPPORT);
  assert.doesNotMatch(brief, /HOLD|add-widget.*openspec update|Run `openspec update`/);
});

test("3.3: upgrade reports the same support line the brief does, and says nothing under 2.x", () => {
  const cwd = openspecRepo();
  const out = runCombined(["upgrade"], { cwd, env: { PM_OPENSPEC_VERSION: "1.17.0" } });
  assert.match(out, SUPPORT);
  assert.match(out, /1\.17\.0/);
  assert.doesNotMatch(runCombined(["upgrade"], { cwd, env: { PM_OPENSPEC_VERSION: "2.1.0" } }), /OpenSpec \d/);
});

// ─────────── the engine must never mutate through the CLI ───────────

test("gh#128: no engine source runs `openspec` with anything but a read-only flag", () => {
  // pm is an INSTRUCTION layer, never an INTEGRATION layer. Reading a local version is a read; `openspec update`/`init`/`archive` are
  // mutations, and the engine emits those as text for the user to run. A source scan rather than a behavioral assertion, because the failure
  // this guards is a NEW call site in a file no future test would think to look at.
  const libDir = path.join(path.dirname(new URL(import.meta.url).pathname), "..", "..", "lib");
  const offenders = [];
  for (const f of fs.readdirSync(libDir)) {
    if (!f.endsWith(".mjs")) continue;
    const src = engineCode(`scripts/lib/${f}`);
    // Any exec* whose argv[0] is the openspec binary must pass exactly ["--version"].
    const re = /exec(?:File)?Sync\(\s*"openspec"\s*,\s*(\[[^\]]*\])/g;
    let m;
    while ((m = re.exec(src))) {
      // The two read-only questions the engine may ask: the version and whether a change validates (gh#243), both from tool-currency.mjs.
      const argv = m[1].replace(/\s/g, "");
      if (argv !== '["--version"]' && !(f === "tool-currency.mjs" && argv === '["validate",id,"--strict"]')) {
        offenders.push(`${f}: ${m[1]}`);
      }
    }
    if (/exec(?:File)?Sync\(\s*[`"'][^`"']*\bopenspec\b/.test(src.replace(/execFileSync\(\s*"openspec"/g, "")))
      offenders.push(`${f}: openspec inside a shell command string`);
  }
  assert.deepEqual(offenders, [],
    "the engine may only ever ask openspec for its version or whether a change validates — every mutation is emitted as an " +
    "instruction for the user to run");
});

test("gh#196: a present openspec whose --version outlasts the timeout reads UNKNOWN (silent), and the only argv it gets is --version", () => {
  const cwd = openspecRepo();
  // A wrapper with no package.json beside it, so the file read cannot answer and the spawn fallback runs.
  const bin = path.join(cwd, "slow-bin");   // inside tmpRepo(), which is removed at exit
  fs.mkdirSync(bin);
  const argvLog = path.join(bin, "argv.log");
  fs.writeFileSync(path.join(bin, "openspec"),
    `#!/bin/sh\necho "$@" >> "${argvLog}"\nsleep 5\necho 1.13.0\n`, { mode: 0o755 });
  const env = { PATH: `${bin}${path.delimiter}${process.env.PATH}`, PM_OPENSPEC_SPAWN_TIMEOUT_MS: "300", PM_OPENSPEC_VERSION: undefined };
  const brief = parseBrief(cwd, { env });
  assert.doesNotMatch(brief, /OpenSpec \d|OpenSpec drift/, "slow is unknown, and unknown is not a claim");
  const argv = fs.readFileSync(argvLog, "utf8").trim().split("\n");
  assert.ok(argv.length >= 1, "the probe really ran (non-vacuity)");
  for (const line of argv) assert.equal(line, "--version");
});
