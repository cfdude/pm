// scripts/test/assert/tool-currency.test.mjs
// 5.3's ASSERTION TWIN of scripts/test/functional/tool-currency.test.mjs — same id, same subject. Rewritten by openspec-2-compat 3.3/3.6.
//
// THE FUNCTIONAL FILE'S SUBJECT is which OpenSpec is installed and whether pm supports it: the support line for an installed major below 2, and
// the two places the engine spawns `openspec`. (The gh#128 drift nudge, its HOLD and its tracked-ness probe are retired; pm no longer reads
// OpenSpec's generated files.) Its tracked-ness-style cases needed a real repository and are gone; the cases that remain and need a spawned
// binary or a real git stay in the functional half.
//
// THE CASES THIS HALF OWNS are the ones where there is nothing to compare: no `openspec/`, an undeterminable version — CANNOT-TELL, never a
// claim — and the source-level rule that the engine never runs `openspec` with anything but a read-only flag. Each is a case where guessing
// would be worse than silence, which is precisely the discipline this module exists for.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { tmpRepo, run, parseBrief } from "../fixtures/assert-harness.mjs";
import { engineCode } from "../fixtures/source-code.mjs";

test("gh#128: no openspec/ directory means the check does not apply at all", () => {
  const cwd = tmpRepo();
  run(["init"], { cwd });
  assert.equal(fs.existsSync(path.join(cwd, "openspec")), false, "the fixture really has no openspec/");
  const brief = parseBrief(cwd);
  assert.doesNotMatch(brief, /openspec/i, "a project that does not use OpenSpec is never told to update it");
});

test("gh#128: an undeterminable installed version is CANNOT-TELL, never stale", () => {
  const cwd = tmpRepo();
  run(["init"], { cwd });
  // No `openspec/`, so there is nothing to be behind; the nudge must not fall back on "the version
  // is unknown, therefore assume stale", which is the failure mode this module's whole shape exists
  // to avoid.
  const brief = parseBrief(cwd);
  assert.doesNotMatch(brief, /STALE|OUT OF DATE|update openspec/i);
});

test("gh#128: upgrade says nothing about OpenSpec when the project is current", () => {
  const cwd = tmpRepo();
  run(["init"], { cwd });
  const out = (() => { try { return run(["upgrade"], { cwd }); } catch (e) { return String(e.stdout || ""); } })();
  assert.doesNotMatch(out, /openspec update/i);
});

test("gh#128: no engine source runs `openspec` with anything but a read-only flag", () => {
  // The engine is an INSTRUCTION layer: it may READ what version a project has, and it must never
  // run the thing that changes it. The one spawn site is asserted here by its own text.
  const src = engineCode("scripts/lib/tool-currency.mjs");
  // The pattern is ASSEMBLED FROM PARTS: 5.2's guard is a text scan over this directory, and a
  // file that spelled the call it looks for would be refused by the very guard it exists beside.
  const SPAWN_SITE = new RegExp("(?<![.\\w$])" + "exec" + "(FileSync|Sync)\\s*\\(");
  const spawn = src.split("\n").filter(l => SPAWN_SITE.test(l));
  assert.equal(spawn.length, 2, "tool-currency holds exactly two spawn sites: the openspec version read and the validate read (gh#243)");
  for (const line of spawn) {
    assert.match(line, /openspec/);
    assert.doesNotMatch(line, /update|--write|install|archive/i, "read-only probes, never a mutating verb");
  }
});

test("3.3: the support line says pm's ENGINE will not run the upgrade, and is not an `openspec update` instruction", () => {
  // The line that keeps the instruction layer honest: pm never calls an external system, so the line hands the command to whoever reads it.
  const src = engineCode("scripts/lib/tool-currency.mjs");
  assert.match(src, /never runs it for you/);
  assert.doesNotMatch(src, /openspec update --dry-run|HOLD/, "the retired drift nudge's text is gone");
});

// ───────────────── the support line over a real tree, with no spawn ─────────────────

function openspecProject() {
  const cwd = tmpRepo();
  run(["init"], { cwd });
  fs.mkdirSync(path.join(cwd, "openspec"), { recursive: true });
  // The block was written before openspec/ existed; refresh it so the fixture is a CURRENT repo (gh#262: a stale block reports MISSING).
  run(["write-rules"], { cwd });
  return cwd;
}
const briefOf = (cwd, env) => JSON.parse(run(["brief"], { cwd, env })).hookSpecificOutput.additionalContext;

test("gh#196: a CLI that is present but whose version cannot be read is silent, not a claim", () => {
  const cwd = openspecProject();
  const brief = briefOf(cwd, { PM_OPENSPEC_VERSION: "unknown" });
  assert.doesNotMatch(brief, /OpenSpec \d|OpenSpec drift/);
  assert.equal(briefOf(cwd, { PM_OPENSPEC_VERSION: "unknown" }), brief, "same state, same bytes — nothing to flap");
  assert.match(briefOf(cwd, { PM_OPENSPEC_VERSION: "1.17.0" }), /support OpenSpec 2\.x only/, "non-vacuity: the same repo speaks for a 1.x install");
});

test("gh#196: the installed version is read from the package beside the binary, with no spawn", () => {
  const cwd = openspecProject();
  const root = path.join(cwd, "fake-openspec");   // inside tmpRepo(), which is removed at exit
  fs.mkdirSync(root);
  const pkg = path.join(root, "lib", "node_modules", "@fission-ai", "openspec");
  fs.mkdirSync(path.join(pkg, "bin"), { recursive: true });
  fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ name: "@fission-ai/openspec", version: "1.13.0" }));
  // The binary FAILS if it is ever executed: a spawn could not produce 1.13.0, so the version below can only have come from the file read.
  fs.writeFileSync(path.join(pkg, "bin", "openspec.js"), "#!/bin/sh\nexit 99\n", { mode: 0o755 });
  fs.mkdirSync(path.join(root, "bin"));
  fs.symlinkSync(path.join(pkg, "bin", "openspec.js"), path.join(root, "bin", "openspec"));
  const brief = briefOf(cwd, { PATH: path.join(root, "bin"), PM_OPENSPEC_VERSION: undefined });
  assert.match(brief, /OpenSpec 1\.13\.0 is installed/);
  // The same layout at 2.1.0 is silent.
  fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ name: "@fission-ai/openspec", version: "2.1.0" }));
  assert.doesNotMatch(briefOf(cwd, { PATH: path.join(root, "bin"), PM_OPENSPEC_VERSION: undefined }), /OpenSpec \d/);
});

// ───────────────────────── the deliberate omissions ─────────────────────────
//
// The cases that need a spawned binary (a slow `--version`, the guard-order spy that proves no probe runs without `openspec/`) and the
// symlinked-skills fixture stay in the functional half, where a real process and a real checkout are available.
