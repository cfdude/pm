// scripts/test/unit/version-field.test.mjs
// openspec-2-compat 1.1 (history-fixtures, "The version stamp is read by a frozen module that cannot refuse a file").
// The stamp reader is a pure function of TEXT: text in, {kind, version?} out. No path, no git, so the unit rung.

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import { cmpVer as cmpVerFrozen, readVersionField } from "../../lib/version-field.mjs";
import { cmpVer as cmpVerReexport } from "../../lib/plugin-meta.mjs";
import { shapeProblem } from "../../lib/store.mjs";

const ok = (version) => ({ kind: "ok", version });
const ABSENT = { kind: "absent" };
const UNREADABLE = { kind: "unreadable" };

/** One row per scenario of the spec requirement, plus the shapes the history harness meets. */
const TABLE = [
  ["a well-formed stamp", '{"pmVersion":"0.40.0","version":1}', ok("0.40.0")],
  ["a suffix after the patch is ignored", '{"pmVersion":"0.56.0-rc.1"}', ok("0.56.0")],
  ["a build suffix is ignored", '{"pmVersion":"1.2.3+build.5"}', ok("1.2.3")],
  ["multi-digit components", '{"pmVersion":"10.20.30"}', ok("10.20.30")],
  ["the 0.2.0 shape has no key", '{"version":1,"epics":[]}', ABSENT],
  ["the schema counter is not the stamp", '{"version":1}', ABSENT],
  ["a non-string stamp", '{"pmVersion":58}', ABSENT],
  ["a null stamp", '{"pmVersion":null}', ABSENT],
  ["a stamp with no semver triple", '{"pmVersion":"unknown"}', ABSENT],
  ["a two-part stamp", '{"pmVersion":"0.58"}', ABSENT],
  ["an empty string stamp", '{"pmVersion":""}', ABSENT],
  ["a nested key is not the top-level stamp", '{"meta":{"pmVersion":"0.40.0"}}', ABSENT],
  ["an empty object", "{}", ABSENT],
  ["empty text", "", UNREADABLE],
  ["whitespace only", "  \n", UNREADABLE],
  ["truncated JSON", '{"pmVersion":"0.40.0","epics":[', UNREADABLE],
  ["a JSON array", '[{"pmVersion":"0.40.0"}]', UNREADABLE],
  ["JSON null", "null", UNREADABLE],
  ["a JSON string", '"0.40.0"', UNREADABLE],
  ["a JSON number", "58", UNREADABLE],
];

for (const [name, text, want] of TABLE) {
  unitTest(`version-field: ${name}`, () => {
    assert.deepEqual(readVersionField(text), want);
  });
}

unitTest("version-field: a file the strict reader refuses still yields its stamp", () => {
  const text = JSON.stringify({ pmVersion: "0.30.0", version: 1, epics: "not-an-array" });
  assert.ok(shapeProblem(JSON.parse(text)), "the fixture must be one shapeProblem refuses, or this proves nothing");
  assert.deepEqual(readVersionField(text), ok("0.30.0"));
});

unitTest("version-field: non-string input never throws", () => {
  for (const v of [undefined, null, 5, {}, []]) assert.doesNotThrow(() => readVersionField(v));
  assert.deepEqual(readVersionField(undefined), UNREADABLE);
});

unitTest("version-field: cmpVer is the same function beside the reader and through plugin-meta", () => {
  assert.equal(cmpVerReexport, cmpVerFrozen);
  assert.ok(cmpVerFrozen("0.58.0", "0.57.0") > 0);
  assert.ok(cmpVerFrozen("0.9.0", "0.10.0") < 0);
  assert.equal(cmpVerFrozen("1.0.0", "1.0.0"), 0);
});
