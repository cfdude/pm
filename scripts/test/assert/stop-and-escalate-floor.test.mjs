import "../fixtures/assert-git-shim.mjs";  // the run-time git counter, installed in THIS process

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GATE_PROCEDURE_ITEMS } from "../../lib/rules.mjs";

// stop-and-escalate-floor: the PATH half (failure-floor requirements 4 and 6). The rendered text, the size cap and the settings
// matrix are asserted on the unit rung (`unit/stop-and-escalate-floor.test.mjs`); what is here reads shipped FILES.

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const shipped = (rel) => fs.readFileSync(path.join(REPO, rel), "utf8");
const TITLE = "Stop and escalate at the second failure.";
const MIRRORS = ["skills/conductor/SKILL.md", "commands/epic.md", "commands/status.md"];
const norm = (s) => s.replace(/[`*_]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
const itemBody = (text, n) => {
  const lines = text.split("\n");
  const start = lines.findIndex(l => l.trim().startsWith(`${n}. **${TITLE}**`));
  assert.ok(start !== -1, `no numbered item ${n}. **${TITLE}** found`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex(l => /^\s*\d+\.\s+\*\*/.test(l) || /^## /.test(l));
  return [lines[start], ...(end === -1 ? rest : rest.slice(0, end))].join("\n");
};

test("3.1 every mirror carries item 9 NUMBERED, with each declared claim inside its own body", () => {
  const item = GATE_PROCEDURE_ITEMS.find(i => i.title === TITLE);
  assert.ok(item, "the item must exist in the generator");
  assert.equal(GATE_PROCEDURE_ITEMS.indexOf(item) + 1, 9);
  for (const rel of MIRRORS) {
    const body = norm(itemBody(shipped(rel), 9));
    for (const claim of item.mustSay) {
      assert.ok(body.includes(norm(claim)), `${rel} item 9 is missing "${claim}"`);
    }
  }
});

test("3.1 the README gate-procedure paragraph says nine, and no shipped surface still says eight", () => {
  const readme = shipped("README.md");
  assert.match(readme, /gate procedure of nine numbered, required task items/);
  for (const rel of ["README.md", ...MIRRORS]) {
    assert.doesNotMatch(shipped(rel), /gate procedure of eight|eight numbered|items 1 to 8/i, `${rel} still counts eight`);
  }
});

test("3.3 the spend-guard doc says the floor covers repeated failures of any role", () => {
  assert.match(norm(shipped("commands/spend-guard.md")), /floor .*covers repeated failures of any role/);
});

test("2.2 no MIGRATIONS entry exists for 0.57.0: the floor adds no state field (design D8)", () => {
  assert.doesNotMatch(shipped("scripts/lib/migrations.mjs"), /release:\s*"0\.57\.0"/);
});
