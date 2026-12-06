// scripts/test/assert/upgrade-order-doc.test.mjs
// gh-cfdude-pm-262 task 7.1 (FILE rung), rewritten by openspec-2-compat 3.5. It once pinned step 4 of commands/upgrade.md, which told the reader to
// run `openspec update` BEFORE /pm:upgrade, preview it with --dry-run and act on the drift, RESIDUAL and MISSING lines. pm no longer reads
// OpenSpec's generated files and no longer prints a drift line (design D3), so the step is gone and steps 5 and 6 are 4 and 5. This file now pins
// that ABSENCE, and that the renumbering is whole: the commit step is step 4, the status step is step 5, and nothing still points at a number
// that moved.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "../fixtures/assert-harness.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const upgrade = fs.readFileSync(path.join(ROOT, "commands", "upgrade.md"), "utf8");
const procedure = upgrade.slice(0, upgrade.indexOf("## The rules-authoring surface"));

test("3.5 the OpenSpec drift step is absent from the /pm:upgrade procedure", () => {
  assert.ok(procedure.length > 1000, "the procedure section was located");
  assert.doesNotMatch(procedure, /Act on any OpenSpec drift line/);
  assert.doesNotMatch(procedure, /openspec update/);
  assert.doesNotMatch(procedure, /OpenSpec addenda RESIDUAL|HOLD|--dry-run|generatedBy/);
});

test("3.5 the commit step is step 4 and the status step is step 5, with the numbered list unbroken", () => {
  assert.match(procedure, /^4\. \*\*Commit what the upgrade just rewrote\.\*\*/m);
  assert.match(procedure, /^5\. Show the result with `\/pm:status`\./m);
  assert.doesNotMatch(procedure, /^6\. /m, "no sixth step remains");
  const nums = [...procedure.matchAll(/^(\d+)\. /gm)].map((m) => Number(m[1]));
  assert.deepEqual(nums, [1, 2, 3, 4, 5]);
});

test("3.5 the commit step's cross-reference points at the renumbered status step, and no sentence still cites the removed step", () => {
  assert.match(procedure, /BEFORE step 5: `\/pm:status` re-renders `PROJECT\.md`/);
  assert.doesNotMatch(procedure, /BEFORE step 6/);
  assert.doesNotMatch(procedure, /OpenSpec branch of step 4/);
});

test("the two lines `upgrade` still prints each have guidance inside step 4: the OpenSpec-major-1 support line and the MISSING line", () => {
  const step4 = procedure.slice(procedure.search(/^4\. \*\*Commit/m), procedure.search(/^5\. Show/m));
  assert.match(step4, /OpenSpec 1\./);
  assert.match(step4, /upgrade the OpenSpec CLI to 2\.x yourself/);
  assert.match(step4, /OpenSpec addenda MISSING/);
  assert.match(step4, /run `write-rules`/);
});
