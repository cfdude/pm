// scripts/test/assert/floor-mirrors.test.mjs
// openspec-2-compat 5.3 (failure-floor, "Every mirror carries the same claim", cfdude/pm#288).
// FILE rung: BYTES on disk. Item 9's escalation clause is mirrored in three shipped documents and in this repo's managed CLAUDE.md block; each must
// say "At or above that tier: ask the user" and none may keep "Already at that tier". The managed block changes only through the `rules` refresh.

import "../fixtures/assert-git-shim.mjs";
import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const read = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8").replace(/\s+/g, " ");
const CLAIM = "At or above that tier: ask the user";
const OLD = "Already at that tier";

const MIRRORS = ["skills/conductor/SKILL.md", "commands/epic.md", "commands/status.md", "scripts/lib/rules.mjs"];

for (const rel of MIRRORS) {
  test(`5.3 ${rel} carries the claim and not the old wording`, () => {
    const text = read(rel);
    assert.ok(text.includes(CLAIM), `${rel} must say "${CLAIM}"`);
    assert.ok(!text.includes(OLD), `${rel} still says "${OLD}"`);
  });
}

test("5.3 the managed CLAUDE.md block carries the claim and not the old wording", () => {
  const text = read("CLAUDE.md");
  const begin = text.indexOf("<!-- BEGIN pm-conductor rules");
  const end = text.indexOf("<!-- END pm-conductor rules -->");
  assert.ok(begin !== -1 && end > begin, "the managed block markers must be present");
  const block = text.slice(begin, end);
  assert.ok(block.includes(CLAIM), `the managed block must say "${CLAIM}" (refresh it with the rules verb)`);
  assert.ok(!block.includes(OLD), `the managed block still says "${OLD}"`);
});
