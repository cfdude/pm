// scripts/test/unit/openspec-ops.test.mjs
// openspec-2-compat 3.1 (openspec-2-support, "Every OpenSpec operation pm names is the OpenSpec 2.x skill, from one map").
// UNIT rung: values over the frozen map. Task 0.2 (verification-2x.txt items 2 and 3) confirmed the six skill names on a real 2.1.0
// install and the invoke form for `propose` ONLY; the other five invoke forms are UNVERIFIED and the map's source says so per entry.

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import { OPENSPEC_OPS, OPENSPEC_OP_NAMES } from "../../lib/openspec-ops.mjs";

const SKILLS = {
  propose: "openspec-propose",
  apply: "openspec-apply-change",
  archive: "openspec-archive-change",
  sync: "openspec-sync-specs",
  update: "openspec-update-change",
  explore: "openspec-explore",
};

unitTest("3.1 the map holds exactly the six default-install operations", () => {
  assert.deepEqual([...OPENSPEC_OP_NAMES].sort(), ["apply", "archive", "explore", "propose", "sync", "update"]);
  assert.deepEqual(Object.keys(OPENSPEC_OPS).sort(), [...OPENSPEC_OP_NAMES].sort());
});

for (const [op, skill] of Object.entries(SKILLS)) {
  unitTest(`3.1 ${op}: skill is ${skill}, invoke is a slash form of that skill, and neither is an /opsx: command`, () => {
    const e = OPENSPEC_OPS[op];
    assert.equal(e.skill, skill);
    assert.equal(e.invoke, `/${skill}`);
    assert.ok(!e.skill.includes("opsx") && !e.invoke.includes("opsx"));
  });
}

unitTest("3.1 the map is frozen, entry by entry", () => {
  assert.ok(Object.isFrozen(OPENSPEC_OPS));
  for (const e of Object.values(OPENSPEC_OPS)) assert.ok(Object.isFrozen(e));
  assert.ok(Object.isFrozen(OPENSPEC_OP_NAMES));
});

unitTest("3.1 a mapped invoke names its skill only: no onboard, verify or bulk-archive entry exists (not in the default install)", () => {
  for (const name of ["onboard", "verify", "bulk-archive", "new", "continue", "ff"]) assert.equal(OPENSPEC_OPS[name], undefined, name);
});
