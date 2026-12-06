// scripts/test/sweeps/openspec-no-stamp-read.test.mjs
// openspec-2-compat 3.3 (openspec-2-support, "The project-stamp drift check is retired", scenario "No project-stamp read remains").
// Two sweeps over engine CODE (engineCode blanks comments, so prose that names a path or a key can neither satisfy nor trip them):
//   (a) no module under scripts/lib or scripts/conductor.mjs spells `generatedBy`, `.claude/skills/openspec` or `.claude/commands/opsx`;
//   (b) tool-currency.mjs and openspec-addenda.mjs hold no scan of the skills directory: no `readdirSync` of a `.claude/skills` path filtered by
//       `isDirectory()` and the `openspec-` prefix, which is what the deleted drift reader and the deleted RESIDUAL reader did.
// The `statSync(...).isDirectory()` that tests for the `openspec/` directory ITSELF is a different call and is not in scope.

import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { engineCode } from "../fixtures/source-code.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LIB = path.join(REPO, "scripts", "lib");

const engineFiles = () => [
  "scripts/conductor.mjs",
  ...fs.readdirSync(LIB).filter((f) => f.endsWith(".mjs")).sort().map((f) => `scripts/lib/${f}`),
];

const STAMP = [/generatedBy/, /\.claude\/skills\/openspec/, /\.claude\/commands\/opsx/];
/** Sweep (a): every code line that spells a stamp key or a generated-file path. `files` is `{ rel: code }`. */
export function sweepStampReads(files) {
  const findings = [];
  for (const [rel, code] of Object.entries(files)) {
    code.split("\n").forEach((line, i) => {
      if (STAMP.some((re) => re.test(line))) findings.push(`${rel}:${i + 1}  ${line.trim()}`);
    });
  }
  return findings;
}

/** Sweep (b): the skills-directory scan shape, in one file's code: a `readdirSync` of something naming `skills` AND an `openspec-` prefix test. */
export function sweepSkillsScan(rel, code) {
  const findings = [];
  const scansDir = /readdirSync\([^)]*skills/.test(code) || /listFiles\([^)]*skills/.test(code);
  const prefix = /startsWith\(\s*["']openspec-["']\s*\)/.test(code);
  if (scansDir) findings.push(`${rel}: a scan of the .claude/skills directory`);
  if (prefix) findings.push(`${rel}: an \`openspec-\` name-prefix filter`);
  return findings;
}

test("3.3a no engine code reads or names a generatedBy stamp or a generated OpenSpec file path", () => {
  const files = Object.fromEntries(engineFiles().map((rel) => [rel, engineCode(rel)]));
  assert.deepEqual(sweepStampReads(files), [], "pm does not read, scan or test git-tracking of OpenSpec's generated files (design D3)");
});

test("3.3b tool-currency.mjs and openspec-addenda.mjs hold no skills-directory scan", () => {
  const findings = ["scripts/lib/tool-currency.mjs", "scripts/lib/openspec-addenda.mjs"].flatMap((rel) => sweepSkillsScan(rel, engineCode(rel)));
  assert.deepEqual(findings, []);
});

test("3.3 the sweeps DISCRIMINATE: a stamp read, a path, a comment, and the two scan shapes", () => {
  assert.equal(sweepStampReads({ "scripts/lib/x.mjs": 'const m = txt.match(/generatedBy: "(.+)"/);' }).length, 1);
  assert.equal(sweepStampReads({ "scripts/lib/x.mjs": 'const p = ".claude/skills/openspec-apply/SKILL.md";' }).length, 1);
  assert.equal(sweepStampReads({ "scripts/lib/x.mjs": 'const p = ".claude/commands/opsx/archive.md";' }).length, 1);
  assert.equal(sweepStampReads({ "scripts/lib/x.mjs": "const a = 1;" }).length, 0);
  assert.equal(sweepSkillsScan("f", 'fs.readdirSync(path.join(root, ".claude", "skills"), { withFileTypes: true })').length, 1);
  assert.equal(sweepSkillsScan("f", 'd.isDirectory() && d.name.startsWith("openspec-")').length, 1);
  assert.equal(sweepSkillsScan("f", 'fs.statSync(path.join(root, "openspec")).isDirectory()').length, 0, "the openspec/ test is a different call");
});
