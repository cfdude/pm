// scripts/test/unit/openspec-support-line.test.mjs
// openspec-2-compat 3.3 (openspec-2-support, "pm states that OpenSpec 2.x is the only supported major"; "No openspec directory means no probe").
// UNIT rung: `openspecSupportLine` is a pure decision over two injected answers (does `openspec/` exist, what did the CLI report), so no
// filesystem and no spawn. The wiring over a real tree is in functional/tool-currency.test.mjs and its assert twin.

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import * as toolCurrency from "../../lib/tool-currency.mjs";

const { openspecSupportLine } = toolCurrency;
const line = (installed, exists = () => true) => openspecSupportLine({ exists, installed: () => installed });

unitTest("3.3 major 1: exactly one line, naming the installed version and OpenSpec 2.x", () => {
  const l = line({ version: "1.17.0" });
  assert.equal(typeof l, "string");
  assert.ok(!l.includes("\n"), "one line");
  assert.ok(l.includes("1.17.0"));
  assert.ok(l.includes("OpenSpec 2.x"));
  assert.ok(!l.includes("openspec update"), "no `openspec update` nudge (design D3)");
  assert.ok(!l.includes("--dry-run"));
});

unitTest("3.3 major 0 is below 2 too", () => {
  assert.ok(line({ version: "0.9.1" }).includes("0.9.1"));
});

unitTest("3.3 major 2 and above: no line", () => {
  assert.equal(line({ version: "2.1.0" }), null);
  assert.equal(line({ version: "2.0.0" }), null);
  assert.equal(line({ version: "3.4.5" }), null);
  assert.equal(line({ version: "10.0.0" }), null);
});

unitTest("3.3 absent, unknown and unparseable are not a claim: no line", () => {
  assert.equal(line({ absent: true }), null);
  assert.equal(line({ unknown: true }), null);
  assert.equal(line({ version: "garbage" }), null);
  assert.equal(line({}), null);
  assert.equal(line(undefined), null);
});

unitTest("3.3 GUARD ORDER: no openspec/ directory means the CLI is never asked, and there is no line", () => {
  let asked = 0;
  const l = openspecSupportLine({ exists: () => false, installed: () => { asked++; return { version: "1.17.0" }; } });
  assert.equal(l, null);
  assert.equal(asked, 0, "the existence check runs BEFORE the version question");
});

unitTest("3.3 with openspec/ present the CLI is asked exactly once", () => {
  let asked = 0;
  openspecSupportLine({ exists: () => true, installed: () => { asked++; return { version: "2.1.0" }; } });
  assert.equal(asked, 1);
});

unitTest("3.3 the project-stamp drift check is gone from the module's surface", () => {
  for (const name of ["generatedByOf", "projectOpenspecVersion", "generatedArtifactsTracked", "OPENSPEC_GENERATED_PATHS", "openspecCurrency", "openspecCurrencyLines"]) {
    assert.equal(toolCurrency[name], undefined, name);
  }
});
