// scripts/test/unit/openspec-addenda.test.mjs
// gh-cfdude-pm-262 task 2, rewritten by openspec-2-compat 3.4 (openspec-2-support, "Addenda follow the 2.x text and the residual detector is gone").
// UNIT rung: values over injected inputs, no filesystem. The bytes a repo's CLAUDE.md holds are in assert/openspec-addenda.test.mjs.
// WHAT WENT: the RESIDUAL detector (it read OpenSpec's generated skill files, which pm no longer reads) and the PM_OPENSPEC_ADDENDA registry
// that fed it. WHAT STAYS: the MISSING check (it reads only the managed block) and the section text, now unconditional on `openspec/`.

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import { RULES_BEGIN, RULES_END } from "../../lib/constants.mjs";
import * as addenda from "../../lib/openspec-addenda.mjs";
import {
  OPENSPEC_ADDENDA_BULLET_MAX_BYTES, OPENSPEC_ADDENDA_HEADING, OPENSPEC_ADDENDA_MAX_BYTES,
  openspecAddendaFindingLines, openspecAddendaFindings, openspecAddendaSectionText,
} from "../../lib/openspec-addenda.mjs";

const inBlock = (body) => `# CLAUDE.md\n\n${RULES_BEGIN}\n${body}\n${RULES_END}\n`;
const WITH_HEADING = inBlock(`${OPENSPEC_ADDENDA_HEADING}\n\nbody`);
const bytes = (s) => Buffer.byteLength(s, "utf8");
const SECTION = openspecAddendaSectionText({ hasOpenspec: true });
const BULLETS = SECTION.split("\n").filter((l) => l.startsWith("- "));

unitTest("3.4 the RESIDUAL detector and its registry no longer exist", () => {
  assert.equal(addenda.PM_OPENSPEC_ADDENDA, undefined);
  assert.equal(addenda.OPENSPEC_ADDENDA_MAX_BYTES_FULL, undefined, "one section cap, not a base cap and a full cap");
  const f = openspecAddendaFindings({ hasOpenspec: true, blockText: WITH_HEADING });
  assert.deepEqual(Object.keys(f), ["missing"], "only MISSING is a finding");
  assert.deepEqual(f.missing, []);
});

unitTest("3.4 MISSING exactly when the managed block lacks the heading; a block with it is silent; no rules target says nothing", () => {
  assert.deepEqual(openspecAddendaFindings({ hasOpenspec: true, blockText: inBlock("## Boards") }).missing, [{ id: "archive-sync-kept-allowance" }]);
  assert.deepEqual(openspecAddendaFindings({ hasOpenspec: true, blockText: WITH_HEADING }), { missing: [] });
  assert.deepEqual(openspecAddendaFindings({ hasOpenspec: true, blockText: null }), { missing: [] }, "no rules target at all says nothing");
  assert.deepEqual(openspecAddendaFindings({ hasOpenspec: false, blockText: "no heading" }), { missing: [] }, "no openspec/ is not a finding");
});

unitTest("3.4 MISSING reads only the text between the managed-block markers: a user's own heading OUTSIDE the block does not hide it", () => {
  const outside = `${OPENSPEC_ADDENDA_HEADING}\n\nmy own notes\n\n${inBlock("## Boards")}`;
  assert.equal(openspecAddendaFindings({ hasOpenspec: true, blockText: outside }).missing.length, 1);
  assert.equal(openspecAddendaFindings({ hasOpenspec: true, blockText: OPENSPEC_ADDENDA_HEADING }).missing.length, 1, "no markers at all is no block");
});

unitTest("3.4 the MISSING line names the id, says how to refresh, and carries NO `openspec update --dry-run` tail", () => {
  const lines = openspecAddendaFindingLines(openspecAddendaFindings({ hasOpenspec: true, blockText: "no heading" }));
  assert.equal(lines.length, 1, "the finding is the only line: nothing is appended to it");
  assert.match(lines[0], /OpenSpec addenda MISSING/);
  assert.ok(lines[0].includes("archive-sync-kept-allowance"));
  assert.ok(lines[0].includes("write-rules"));
  assert.ok(!lines.join("\n").includes("--dry-run") && !lines.join("\n").includes("openspec update"));
  assert.doesNotMatch(lines.join("\n"), /RESIDUAL/);
});

unitTest("3.4 a clean state renders nothing", () => {
  assert.deepEqual(openspecAddendaFindingLines({ missing: [] }), []);
});

unitTest("3.4 the section is emitted whenever openspec/ exists, with ALL THREE guardrail bullets, in skill-name and conditional wording", () => {
  assert.ok(SECTION.startsWith(OPENSPEC_ADDENDA_HEADING));
  for (const skill of ["openspec-onboard", "openspec-verify-change", "openspec-bulk-archive-change"]) {
    const b = BULLETS.find((l) => l.includes(`\`${skill}\``));
    assert.ok(b, skill);
    assert.match(b, /^- If the `[a-z-]+` skill is installed, /, "conditional wording: the skill is not in the default install");
  }
  assert.doesNotMatch(SECTION, /\/opsx:/);
  assert.equal(openspecAddendaSectionText({ hasOpenspec: false }), "");
});

unitTest("3.4 the 2.x `update` sentence replaces the generated-file-path sentence: wholesale replacement, pm never edits, no path of a generated file", () => {
  assert.ok(SECTION.includes("`openspec update` replaces the built-in `openspec-*` skill folders wholesale"));
  assert.ok(SECTION.includes("pm never edits them"));
  assert.ok(!SECTION.includes(".claude/skills") && !SECTION.includes(".claude/commands"), "no generated-file path is named");
});

unitTest("3.4 the archive clause is re-anchored on the post-sync comparison and carries no step number", () => {
  assert.ok(SECTION.includes("the archive skill's post-sync comparison"));
  assert.doesNotMatch(SECTION, /\bstep\s*\d/i);
  assert.ok(SECTION.includes("a spec the sync deliberately kept and reported is also a match"));
});

unitTest("3.4 the caps are exported constants with pinned numeric values, and the full section and each bullet are within them", () => {
  assert.equal(OPENSPEC_ADDENDA_MAX_BYTES, 900, "the section cap (measured: 798 bytes for the full section)");
  assert.equal(OPENSPEC_ADDENDA_BULLET_MAX_BYTES, 300, "the per-bullet cap (measured: the longest bullet is 257 bytes)");
  assert.ok(bytes(SECTION) <= OPENSPEC_ADDENDA_MAX_BYTES, `${bytes(SECTION)} bytes`);
  assert.ok(!SECTION.endsWith("\n"));
  assert.equal(BULLETS.length, 4, "the archive clause and the three guardrails");
  for (const b of BULLETS) assert.ok(bytes(b) <= OPENSPEC_ADDENDA_BULLET_MAX_BYTES, `${bytes(b)} bytes: ${b}`);
});

unitTest("3.4 the bulk-archive bullet tells the agent the full disposition call: --status archived --outcome, a reason, and a deferral claim that is never the default", () => {
  assert.ok(SECTION.includes("`update-epic <id> --status archived --outcome <outcome> --reason \"<why>\"`"), SECTION);
  assert.ok(SECTION.includes("(`--no-deferrals` only if there are none)"), "the deferral flag is named as a claim, not a default");
});
