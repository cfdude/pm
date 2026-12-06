// scripts/test/unit/openspec-emitters.test.mjs
// openspec-2-compat 3.2 (openspec-2-support + emitted-instructions): every engine emitter that names an OpenSpec operation interpolates the map
// in scripts/lib/openspec-ops.mjs, so the rules block and the session brief name the 2.x SKILL and no `/opsx:` command.

import assert from "node:assert/strict";
import { unitTest, memoryEngine } from "../fixtures/unit-harness.mjs";
import { rulesBlock } from "../../lib/rules.mjs";
import { KNOWN_PLATFORMS } from "../../lib/constants.mjs";
import { OPENSPEC_OPS } from "../../lib/openspec-ops.mjs";

const parseBrief = (engine) => JSON.parse(engine(["brief"])).hookSpecificOutput.additionalContext;

unitTest("3.2 the rules block names the apply skill where it names the apply operation, and holds no /opsx: on any platform", () => {
  for (const platform of KNOWN_PLATFORMS) {
    const block = rulesBlock(null, "standard", [], platform);
    assert.ok(block.includes(`\`${OPENSPEC_OPS.apply.skill}\` skill runs on any release holding two or more spec files`), platform);
    assert.doesNotMatch(block, /\/opsx:/, platform);
  }
});

unitTest("3.2 the brief names the propose skill for a queued openspec epic with no change on disk", () => {
  const engine = memoryEngine({ version: 1, active: null, detourStack: [], epics: [
    { id: "ghost", title: "ghost", priority: "P1", status: "queued", role: "epic", lane: "openspec", links: [] },
  ]});
  const brief = parseBrief(engine);
  assert.ok(brief.includes(`no change on disk — needs the \`${OPENSPEC_OPS.propose.skill}\` skill`), brief);
  assert.doesNotMatch(brief, /\/opsx:/);
});
