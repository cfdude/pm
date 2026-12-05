// scripts/test/sweeps/pm-paths.test.mjs
// openspec-2-compat 2.3 (pm-paths-resolver, "A second spelling fails the sweep", "No path built from the literal remains").
// Two sweeps over engine source that hold the group-2 refactor in place:
//   (a) no engine module other than scripts/lib/pm-paths.mjs contains the literal `.conductor` OUTSIDE A COMMENT, except the rows of
//       ALLOWLIST below (each a file and the number of code lines that carry it);
//   (b) no `path.join(` call outside pm-paths.mjs has a `".conductor"` argument or a `conductorDir(` argument (the second form is how
//       store.mjs built the record's artifacts from a directory the wrapper handed it).
// BOTH READ CODE ONLY: `engineCode` blanks comments, so prose that names the directory can neither satisfy nor trip them.
//
// THE ALLOWLIST SHRINKS TASK BY TASK. It started (2.3) holding every file that spelled the name; each site task of group 2 moves its
// file onto the resolver and deletes its row in the SAME commit. A row whose count no longer matches fails as STALE, so a row cannot
// linger after its file moved and a second copy cannot hide behind a first. The migration chain and historical fixtures the design
// allows to keep the literal are not engine modules under this scan, so the list is expected to end EMPTY after 2.7.

import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { engineCode } from "../fixtures/source-code.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LIB = path.join(REPO, "scripts", "lib");
const HOME = "scripts/lib/pm-paths.mjs";

/** Every engine module, repo-relative. */
const engineFiles = () => [
  "scripts/conductor.mjs",
  ...fs.readdirSync(LIB).filter((f) => f.endsWith(".mjs")).sort().map((f) => `scripts/lib/${f}`),
];

/** Sweep (a)'s allowlist: `{ file, count, why }`, `count` being the code lines of that file that carry the literal. */
export const ALLOWLIST = [
  { file: "scripts/lib/activity-log.mjs", count: 1, why: "2.4 kind A: the activity segment directory" },
  { file: "scripts/lib/activity-report.mjs", count: 2, why: "2.6 kind C: report text" },
  { file: "scripts/lib/briefing.mjs", count: 1, why: "2.6 kind C: brief warning text" },
  { file: "scripts/lib/commit-watch.mjs", count: 1, why: "2.4 kind A: commitObservePath" },
  { file: "scripts/lib/constants.mjs", count: 1, why: "2.4 kind A: the engine-location probe" },
  { file: "scripts/lib/created-at.mjs", count: 2, why: "2.5 kind B (the pathspec) and 2.6 kind C (a message)" },
  { file: "scripts/lib/dev-log.mjs", count: 1, why: "2.6 kind C: dev-log text" },
  { file: "scripts/lib/gate-guard.mjs", count: 1, why: "2.5 kind B: RECORD_PATH" },
  { file: "scripts/lib/migrations.mjs", count: 1, why: "2.5 kind B: the upgrade pathspec list" },
  { file: "scripts/lib/overhead.mjs", count: 1, why: "2.6 kind C: overhead note" },
  { file: "scripts/lib/purge-logs.mjs", count: 1, why: "2.4 kind A: the log directory" },
  { file: "scripts/lib/refusal.mjs", count: 1, why: "2.6 kind C: refusal text" },
  { file: "scripts/lib/render.mjs", count: 1, why: "2.6 kind C: the PROJECT.md source line" },
  { file: "scripts/lib/rules.mjs", count: 9, why: "2.7 kind E: rules-text lines" },
  { file: "scripts/lib/save-report.mjs", count: 1, why: "2.6 kind C: STATE_UNCHANGED" },
  { file: "scripts/lib/spend-tracking.mjs", count: 5, why: "2.6 kind C: warning and note text" },
  { file: "scripts/lib/spend-tree.mjs", count: 1, why: "2.4 kind A: spendDir" },
  { file: "scripts/lib/state.mjs", count: 1, why: "2.6 kind C: refusal path fallback" },
  { file: "scripts/lib/store.mjs", count: 2, why: "2.6 kind C: STATE_DISPLAY_PATH and the memory-store label" },
  { file: "scripts/lib/subcommands.mjs", count: 28, why: "2.5 kind B (ignore lines, own-files set, startsWith) and 2.6 kind C (messages)" },
  { file: "scripts/lib/update-epic.mjs", count: 3, why: "2.6 kind C: refusal text" },
  { file: "scripts/lib/verb-effects.mjs", count: 21, why: "2.6 kind D: writes descriptions" },
  { file: "scripts/lib/worktree-hygiene.mjs", count: 3, why: "2.6 kind C: refusal text" },
];

/** Sweep (a): every code line outside HOME that spells the directory, and every allowlist row whose count is wrong. `files` is `{ rel: code }`. */
export function sweepLiteral(files, allowlist = ALLOWLIST) {
  const findings = [];
  const seen = new Map(allowlist.map((a) => [a.file, 0]));
  for (const [rel, code] of Object.entries(files)) {
    if (rel === HOME) continue;
    code.split("\n").forEach((line, i) => {
      if (!line.includes(".conductor")) return;
      if (seen.has(rel)) { seen.set(rel, seen.get(rel) + 1); return; }
      findings.push(`${rel}:${i + 1}  ${line.trim()}`);
    });
  }
  for (const a of allowlist) {
    if (files[a.file] !== undefined && seen.get(a.file) !== a.count) findings.push(`STALE allowlist row (${seen.get(a.file)} of ${a.count}) ${a.file}: ${a.why}`);
  }
  return findings;
}

/** The text of the argument list opening at `open` (the index of the `(`), string- and template-aware, or null when unbalanced. */
function argsFrom(code, open) {
  let depth = 0, quote = null;
  for (let i = open; i < code.length; i++) {
    const c = code[i];
    if (quote) {
      if (c === "\\") i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "(") depth++;
    else if (c === ")" && --depth === 0) return code.slice(open + 1, i);
  }
  return null;
}

/** Sweep (b)'s allowlist, shaped like (a)'s: `count` being the offending `path.join(` calls in that file. The nine kind A sites. */
export const JOIN_ALLOWLIST = [
  { file: "scripts/lib/activity-log.mjs", count: 1, why: "2.4 kind A: the activity segment directory" },
  { file: "scripts/lib/commit-watch.mjs", count: 1, why: "2.4 kind A: commitObservePath" },
  { file: "scripts/lib/constants.mjs", count: 1, why: "2.4 kind A: the engine-location probe" },
  { file: "scripts/lib/purge-logs.mjs", count: 1, why: "2.4 kind A: the log directory" },
  { file: "scripts/lib/spend-tree.mjs", count: 1, why: "2.4 kind A: spendDir" },
  { file: "scripts/lib/store.mjs", count: 4, why: "2.4 kind A: pathOf's inline latch, honcho log, session claim and segment names" },
];

/** Sweep (b): every `path.join(` call outside HOME whose argument list holds a `".conductor"` literal or a `conductorDir(` call, and every
 *  allowlist row whose count is wrong. */
export function sweepPathJoins(files, allowlist = JOIN_ALLOWLIST) {
  const findings = [];
  const seen = new Map(allowlist.map((a) => [a.file, 0]));
  for (const [rel, code] of Object.entries(files)) {
    if (rel === HOME) continue;
    for (const m of code.matchAll(/\bpath\.join\(/g)) {
      const args = argsFrom(code, m.index + m[0].length - 1);
      if (args === null || !(/["'`]\.conductor["'`]/.test(args) || /\bconductorDir\(/.test(args))) continue;
      if (seen.has(rel)) { seen.set(rel, seen.get(rel) + 1); continue; }
      findings.push(`${rel}:${code.slice(0, m.index).split("\n").length}  path.join(${args.replace(/\s+/g, " ").trim()})`);
    }
  }
  for (const a of allowlist) {
    if (files[a.file] !== undefined && seen.get(a.file) !== a.count) findings.push(`STALE allowlist row (${seen.get(a.file)} of ${a.count}) ${a.file}: ${a.why}`);
  }
  return findings;
}

const real = () => Object.fromEntries(engineFiles().map((rel) => [rel, engineCode(rel)]));

test("2.3a no engine module spells .conductor in code except pm-paths.mjs and the named allowlist", () => {
  assert.deepEqual(sweepLiteral(real()), [],
    "a second spelling of the record directory: route it through scripts/lib/pm-paths.mjs (recordFile, recordDir, repoRel), or remove the stale allowlist row");
});

test("2.3a the sweep DISCRIMINATES: a spelling in code is found, a comment is not, an allowlisted file is counted exactly", () => {
  assert.deepEqual(sweepLiteral({ "scripts/lib/x.mjs": 'const a = ".conductor/state.json";' }, []), ['scripts/lib/x.mjs:1  const a = ".conductor/state.json";']);
  assert.deepEqual(sweepLiteral({ "scripts/lib/x.mjs": "const a = 1;" }, []), []);
  assert.deepEqual(sweepLiteral({ [HOME]: 'const a = ".conductor";' }, []), [], "the home module is exempt");
  const rows = [{ file: "scripts/lib/x.mjs", count: 1, why: "w" }];
  assert.deepEqual(sweepLiteral({ "scripts/lib/x.mjs": 'a(".conductor");' }, rows), []);
  assert.equal(sweepLiteral({ "scripts/lib/x.mjs": 'a(".conductor");\nb(".conductor");' }, rows).length, 1, "a second copy beside the allowed one is stale");
  assert.equal(sweepLiteral({ "scripts/lib/x.mjs": "a();" }, rows).length, 1, "a row whose file no longer spells it is stale");
});

test("2.3b no path.join call outside pm-paths.mjs builds a record path", () => {
  assert.deepEqual(sweepPathJoins(real()), [], "route the path through recordFile(root, name) or recordDir(root)");
});

test("2.3b the sweep DISCRIMINATES: the literal argument, a conductorDir argument and a multi-line call are found; an unrelated join is not", () => {
  const f = (src) => sweepPathJoins({ "scripts/lib/x.mjs": src }, []);
  assert.equal(f('path.join(root, ".conductor", "state.json")').length, 1);
  assert.equal(f('path.join(conductorDir(root), "x")').length, 1);
  assert.equal(f('path.join(\n  root,\n  ".conductor",\n)').length, 1);
  assert.equal(f('path.join(root, "docs", "plans")').length, 0);
  assert.equal(f('path.join(a, ")", ".conductor")').length, 1, "a paren inside a string does not end the call early");
  assert.equal(sweepPathJoins({ [HOME]: 'path.join(root, ".conductor")' }, []).length, 0, "the home module is exempt");
  const rows = [{ file: "scripts/lib/x.mjs", count: 1, why: "w" }];
  assert.deepEqual(sweepPathJoins({ "scripts/lib/x.mjs": 'path.join(root, ".conductor")' }, rows), []);
  assert.equal(sweepPathJoins({ "scripts/lib/x.mjs": 'path.join(r, ".conductor");\npath.join(r, ".conductor");' }, rows).length, 1, "a second call beside the allowed one is stale");
  assert.equal(sweepPathJoins({ "scripts/lib/x.mjs": "path.join(r, 'a');" }, rows).length, 1, "a row whose file no longer joins it is stale");
});
