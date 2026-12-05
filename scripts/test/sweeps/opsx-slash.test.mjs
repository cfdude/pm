// scripts/test/sweeps/opsx-slash.test.mjs
// openspec-2-compat 3.2 (openspec-2-support, "The slash form lives only in the map").
// ONE sweep over `scripts/` (EXCLUDING scripts/test/, COMMENTS INCLUDED: a comment that teaches an agent a retired command is the same
// defect as an emitter that prints it): no `/opsx:<word>` slash command anywhere, and no `/openspec-<word>` slash invocation outside
// scripts/lib/openspec-ops.mjs, the one home of the invocation forms.
//
// THE ALLOWLIST IS A FILE EXEMPTION, NOT A COUNTED ROW. The spec names openspec-ops.mjs as the sole allowlist entry for the `/opsx:` pattern,
// but that file holds no `/opsx:` text at all (its invoke forms are `/openspec-<skill>`), so a row that demanded a hit there would be stale on
// the day it was written. The exemption therefore does real work only for the second pattern, which is the intent of "the slash form lives
// only in the map".
// The shipped-prose half (commands/, skills/, agents/, README.md) is task 6.1's sweep, not this one.

import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const HOME = "scripts/lib/openspec-ops.mjs";

/** The retired slash command, any operation. */
export const OPSX = /\/opsx:[a-z-]+/g;
/** A slash INVOCATION of an OpenSpec skill: `/openspec-propose`. Not a path segment (`.claude/skills/openspec-*`, `~/openspec-x`): the slash
 *  must not follow a word character, a dot, a star or another slash. */
export const SKILL_SLASH = /(?<![\w.*/~-])\/openspec-[a-z-]+/g;

/** Every text file under scripts/ outside scripts/test/, repo-relative. */
function engineSources() {
  const out = [];
  const walk = (dir) => {
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, d.name);
      const rel = path.relative(REPO, abs).split(path.sep).join("/");
      if (rel === "scripts/test") continue;
      if (d.isDirectory()) walk(abs);
      else if (/\.(mjs|cjs|js|json|sh|md|txt)$/.test(d.name)) out.push(rel);
    }
  };
  walk(path.join(REPO, "scripts"));
  return out.sort();
}

/** Findings over `files` ({ rel: text }). */
export function sweepSlashForms(files) {
  const findings = [];
  for (const [rel, text] of Object.entries(files)) {
    text.split("\n").forEach((line, i) => {
      const hits = [...(line.match(OPSX) || [])];
      if (rel !== HOME) hits.push(...(line.match(SKILL_SLASH) || []));
      for (const h of hits) findings.push(`${rel}:${i + 1}  ${h}`);
    });
  }
  return findings;
}

test("3.2 no engine file spells an /opsx: command or a /openspec-<skill> invocation outside the map", () => {
  const files = Object.fromEntries(engineSources().map((rel) => [rel, fs.readFileSync(path.join(REPO, rel), "utf8")]));
  assert.ok(files[HOME] !== undefined, "the map file is part of the scan");
  assert.deepEqual(sweepSlashForms(files), [],
    "name the operation through scripts/lib/openspec-ops.mjs (OPENSPEC_OPS[op].skill), never as a literal");
});

test("3.2 the sweep DISCRIMINATES: a code literal and a COMMENT are both found; the map file may hold an invocation form", () => {
  assert.equal(sweepSlashForms({ "scripts/lib/x.mjs": 'const a = "/opsx:archive";' }).length, 1);
  assert.equal(sweepSlashForms({ "scripts/lib/x.mjs": "// run /opsx:apply here" }).length, 1, "comments are INCLUDED");
  assert.equal(sweepSlashForms({ "scripts/lib/x.mjs": "// any /opsx:bulk-archive-ish thing" }).length, 1, "any opsx command, not only archive");
  assert.equal(sweepSlashForms({ "scripts/lib/x.mjs": "const a = '`/openspec-propose`';" }).length, 1, "an invocation form outside the map");
  assert.equal(sweepSlashForms({ [HOME]: 'invoke: "/openspec-propose"' }).length, 0, "the map is exempt");
  assert.equal(sweepSlashForms({ [HOME]: "// the old /opsx:archive" }).length, 1, "the exemption covers invocation forms only, never /opsx:");
  assert.equal(sweepSlashForms({ "scripts/lib/x.mjs": "const p = '.claude/skills/openspec-apply-change/SKILL.md';" }).length, 0, "a path segment is not an invocation");
  assert.equal(sweepSlashForms({ "scripts/lib/x.mjs": "const p = 'openspec/changes/x';" }).length, 0);
});
