// scripts/test/sweeps/version-field.test.mjs
// openspec-2-compat 1.7 (history-fixtures, "Every version-stamp reader uses the frozen module"). Two sweeps over engine source:
//   (a) scripts/lib/version-field.mjs has no imports, so no engine change can make it refuse a file it used to read;
//   (b) no engine module reads `.pmVersion` except the frozen reader, the writer `stampVersion`, and a NAMED allowlist.
// Both read CODE only (engineCode strips comments, so prose that names the key cannot satisfy or trip them).

import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { codeOnly, engineCode } from "../fixtures/source-code.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LIB = path.join(REPO, "scripts", "lib");

/** Every engine module, repo-relative. */
const engineFiles = () => [
  "scripts/conductor.mjs",
  ...fs.readdirSync(LIB).filter((f) => f.endsWith(".mjs")).sort().map((f) => `scripts/lib/${f}`),
];

/** A read of the stamp: `.pmVersion`, a bracketed key, or a destructuring (`const { pmVersion: v } = state`). A WRITE (`x.pmVersion = v`) is the writer's, listed separately. */
const READ = /\.pmVersion\b(?!\s*=[^=])|\[\s*["']pmVersion["']\s*\]|\{[^}]*\bpmVersion\b[^}]*\}\s*=[^=]/;

/** THE ALLOWLIST, named by file and by a distinctive substring of the line (not a line number, which moves). Every entry reads the stamp `upgrade`
 *  JUST WROTE from the in-memory state, for message text, or is the writer. `count` is how many lines carry it; a count that no
 *  longer matches fails the sweep, so a stale entry cannot linger and a second copy cannot hide behind a first. */
export const ALLOWLIST = [
  { file: "scripts/lib/version-field.mjs", text: "const raw = parsed.pmVersion;", count: 1, why: "the frozen reader itself" },
  { file: "scripts/lib/plugin-meta.mjs", text: "if (v) state.pmVersion = v;", count: 1, why: "the writer: stampVersion" },
  { file: "scripts/lib/migrations.mjs", text: "pmVersion now ${state.pmVersion || \"unknown\"}", count: 1, why: "upgrade's success line, after stampVersion" },
  { file: "scripts/lib/migrations.mjs", text: "`${state.pmVersion || \"unknown\"} — ${STATE_UNCHANGED} ` +", count: 1, why: "upgrade's idempotent-rerun line, after stampVersion" },
  { file: "scripts/lib/migrations.mjs", text: "const delta = changelogBetween(stamped, state.pmVersion || null);", count: 1, why: "the changelog range's upper bound: the stamp just written" },
  { file: "scripts/lib/migrations.mjs", text: "const boardsNote = boardsAnnouncement(stamped, state.pmVersion || null);", count: 1, why: "the boards announcement's upper bound: the stamp just written" },
  { file: "scripts/lib/board.mjs", text: "const { pmVersion = null, asOf =", count: 1, why: "an OPTION of renderBoard, handed in by the caller (already read through readStamp); not a read of state" },
  { file: "scripts/lib/migrations.mjs", text: "upgrade conductor to ${state.pmVersion || \"unknown\"}", count: 1, why: "the commit nudge's message, after stampVersion" },
];

/** Findings for `files` ({ rel: code }): every stamp read outside the allowlist, and every allowlist entry whose count is wrong. */
export function sweepStampReads(files) {
  const findings = [];
  const seen = new Map(ALLOWLIST.map((a) => [a, 0]));
  for (const [rel, code] of Object.entries(files)) {
    code.split("\n").forEach((line, i) => {
      if (!READ.test(line) && !/\.pmVersion\s*=[^=]/.test(line)) return;
      const entry = ALLOWLIST.find((a) => a.file === rel && line.includes(a.text));
      if (entry) { seen.set(entry, seen.get(entry) + 1); return; }
      findings.push(`${rel}:${i + 1}  ${line.trim()}`);
    });
  }
  for (const [a, n] of seen) {
    if (files[a.file] !== undefined && n !== a.count) findings.push(`STALE allowlist entry (${n} of ${a.count}) ${a.file}: ${a.text}`);
  }
  return findings;
}

/** Every line of `code` (comments already blanked by engineCode/codeOnly) that is an import or a require. */
export function importsIn(code) {
  const hits = [];
  code.split("\n").forEach((line, i) => {
    if (/(^|[^\w$.])import\b\s*[\w{*"'(]|(^|[^\w$.])require\s*\(|\bimport\s*\(/.test(line)) hits.push(`${i + 1}: ${line.trim()}`);
  });
  return hits;
}

test("the frozen reader has no import and no require", () => {
  assert.deepEqual(importsIn(engineCode("scripts/lib/version-field.mjs")), []);
});

test("the import detector sees a static import, a dynamic import and a require", () => {
  for (const src of ['import fs from "node:fs";', 'import { a } from "./a.mjs";', 'import "./a.mjs";', "const m = await import('./a.mjs');", 'const r = require("x");']) {
    assert.ok(importsIn(src).length > 0, src);
  }
  assert.deepEqual(importsIn(codeOnly("// import x from 'y'\nconst important = 1;\nexport const importance = 2;")), []);
});

test("no engine module reads the version stamp except the frozen reader, the writer and the named allowlist", () => {
  const files = Object.fromEntries(engineFiles().map((rel) => [rel, engineCode(rel)]));
  assert.deepEqual(sweepStampReads(files), [],
    "read the stamp with readStamp()/stampedVersionOr() (scripts/lib/state.mjs), which goes through version-field.mjs, or name the read in ALLOWLIST with its reason");
});

test("a reintroduced read of state.pmVersion is a finding, and so is a bracketed one", () => {
  const files = Object.fromEntries(engineFiles().map((rel) => [rel, engineCode(rel)]));
  files["scripts/lib/briefing.mjs"] += '\nconst stamped = state.pmVersion || "0.0.0";\n';
  files["scripts/lib/board.mjs"] += '\nconst v = state["pmVersion"];\n';
  const found = sweepStampReads(files);
  assert.ok(found.some((f) => f.startsWith("scripts/lib/briefing.mjs:")), found.join("\n"));
  assert.ok(found.some((f) => f.startsWith("scripts/lib/board.mjs:")), found.join("\n"));
});

test("a destructured read of the stamp is a finding", () => {
  const files = Object.fromEntries(engineFiles().map((rel) => [rel, engineCode(rel)]));
  files["scripts/lib/briefing.mjs"] += '\nconst { pmVersion: pv } = state;\n';
  files["scripts/lib/board.mjs"] += '\nconst { name, pmVersion } = state;\n';
  const found = sweepStampReads(files);
  assert.ok(found.some((f) => f.startsWith("scripts/lib/briefing.mjs:")), found.join("\n"));
  assert.ok(found.some((f) => f.startsWith("scripts/lib/board.mjs:")), found.join("\n"));
});

test("a second copy of an allowlisted read is a finding, and a vanished one is a stale entry", () => {
  const files = Object.fromEntries(engineFiles().map((rel) => [rel, engineCode(rel)]));
  files["scripts/lib/migrations.mjs"] += '\nconst delta = changelogBetween(stamped, state.pmVersion || null);\n';
  assert.ok(sweepStampReads(files).some((f) => /STALE allowlist entry \(2 of 1\)/.test(f)), "a second copy");
  const gone = Object.fromEntries(engineFiles().map((rel) => [rel, engineCode(rel)]));
  gone["scripts/lib/plugin-meta.mjs"] = gone["scripts/lib/plugin-meta.mjs"].replace("if (v) state.pmVersion = v;", "");
  assert.ok(sweepStampReads(gone).some((f) => /STALE allowlist entry \(0 of 1\)/.test(f)), "a vanished one");
});

test("comments that name the key are not reads", () => {
  assert.deepEqual(sweepStampReads({ "scripts/lib/x.mjs": codeOnly("// state.pmVersion is the stamp\n/* .pmVersion */ const a = 1;\n") }), []);
});
