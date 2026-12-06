// scripts/test/assert/path-goldens.test.mjs
// openspec-2-compat 2.1 (pm-paths-resolver, "The rules block is byte-identical", "Upgrade on a current repo writes no diff").
// CHARACTERIZATION: every PATH-BEARING byte the engine emitted before the group-2 refactor, compared with what it emits now.
// The goldens are committed (scripts/test/fixtures/path-goldens/) and were captured from the unrefactored engine; this file
// reads them and never regenerates its own expectation. Regenerate only at a re-baseline (tasks 3.7 and 5.5):
//   node scripts/test/fixtures/path-goldens.mjs --update-golden
// The "upgrade on a current repo is diff-empty" scenario is the functional history harness's (functional/history-fixtures.test.mjs,
// whose second `upgrade` must leave the tree unchanged for every fixture); the .gitignore `upgrade` and `init` write is pinned here.

import "../fixtures/assert-git-shim.mjs";
import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { GOLDEN_DIR, captureAll } from "../fixtures/path-goldens.mjs";

const walk = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name), base) : [path.relative(base, path.join(dir, d.name)).split(path.sep).join("/")]));

const captured = await captureAll();

test("2.1 the golden set is exactly the captured set (no stale file, none missing)", () => {
  assert.deepEqual(walk(GOLDEN_DIR).sort(), Object.keys(captured).sort());
});

for (const [rel, text] of Object.entries(captured)) {
  test(`2.1 golden ${rel} is byte-identical to the committed capture`, () => {
    assert.equal(text, fs.readFileSync(path.join(GOLDEN_DIR, rel), "utf8"),
      `${rel} differs from its golden; if a group 3 or group 5 wording change is the cause, re-baseline with the diff reviewed`);
  });
}
