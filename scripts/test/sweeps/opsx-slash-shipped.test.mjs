// scripts/test/sweeps/opsx-slash-shipped.test.mjs
// openspec-2-compat 6.1 (openspec-2-support, "A shipped document that names a retired command fails the sweep").
// The shipped-prose half of the `/opsx:` sweep: no `/opsx:<word>` slash command in README.md, commands/, skills/, agents/, hooks/ or
// .claude-plugin/. (The engine half, over scripts/, is opsx-slash.test.mjs.) OpenSpec 2.x ships skills, not `/opsx:*` commands, so shipped prose
// names the operation and its `openspec-*` skill. Historical text (CHANGELOG.md, docs/, openspec/specs/, openspec/changes/archive/) is not
// in the scanned set, so it needs no allowlist row: the scope IS the allowlist.

import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const OPSX = /\/opsx:[a-z-]+/g;
const ROOTS = ["commands", "skills", "agents", "hooks", ".claude-plugin"];

/** Every text file of the shipped surface, repo-relative. */
function shippedFiles() {
  const out = ["README.md"];
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, d.name);
      if (d.isDirectory()) walk(abs);
      else if (/\.(md|json|mjs|sh|txt)$/.test(d.name)) out.push(path.relative(REPO, abs).split(path.sep).join("/"));
    }
  };
  for (const r of ROOTS) walk(path.join(REPO, r));
  return out.sort();
}

/** Findings over `files` ({ rel: text }). */
export function sweepShipped(files) {
  const findings = [];
  for (const [rel, text] of Object.entries(files)) {
    text.split("\n").forEach((line, i) => {
      for (const h of line.match(OPSX) || []) findings.push(`${rel}:${i + 1}  ${h}`);
    });
  }
  return findings;
}

test("6.1 no shipped document names an /opsx: command", () => {
  const files = Object.fromEntries(shippedFiles().map((rel) => [rel, fs.readFileSync(path.join(REPO, rel), "utf8")]));
  assert.ok(files["README.md"] !== undefined && Object.keys(files).length > 20, "the scan reaches README.md and the shipped directories");
  assert.deepEqual(sweepShipped(files), [], "name the operation and its openspec-* skill (e.g. the openspec-archive-change skill), never /opsx:<op>");
});

test("6.1 the sweep DISCRIMINATES: any /opsx: command is found, a skill name is not", () => {
  assert.equal(sweepShipped({ "README.md": "run `/opsx:archive` now" }).length, 1);
  assert.equal(sweepShipped({ "commands/x.md": "`/opsx:bulk-archive` and `/opsx:verify`" }).length, 2);
  assert.equal(sweepShipped({ "commands/x.md": "the `openspec-archive-change` skill" }).length, 0);
  assert.equal(sweepShipped({ "commands/x.md": "run /openspec-propose" }).length, 0);
});
