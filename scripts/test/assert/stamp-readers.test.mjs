// scripts/test/assert/stamp-readers.test.mjs
// openspec-2-compat 1.7 (history-fixtures, "Every version-stamp reader uses the frozen module"). The four readers (the migration gate,
// the brief, the changelog, the board) get the stamp through version-field.mjs, so a state.json the strict reader REFUSES still yields
// its stamp. `upgrade` itself still stops on such a file (it loads the record first); the readers that only need the stamp do not.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { tmpRepo, run, runCombined, writeState } from "../fixtures/assert-harness.mjs";
import { stampOfRecord } from "../../lib/state.mjs";

/** A record shapeProblem refuses (`epics` is not an array) that carries a stamp. */
const REFUSED = { version: 1, active: null, detourStack: [], pmVersion: "0.30.0", epics: "not-an-array" };

test("1.7 the changelog reads the stamp of a state.json the strict reader refuses, and lists what is newer", () => {
  const cwd = tmpRepo();
  writeState(cwd, REFUSED);
  const out = run(["changelog"], { cwd });
  assert.match(out, /^## \[0\.31\.0\]/m, "entries newer than the stamp 0.30.0 are listed");
  assert.doesNotMatch(out, /^## \[0\.30\.0\]/m, "and not the stamp's own");
});

test("1.7 a state.json with no usable stamp makes the changelog list everything, as an absent stamp always did", () => {
  const cwd = tmpRepo();
  writeState(cwd, { version: 1, active: null, detourStack: [], epics: [] });
  assert.match(run(["changelog"], { cwd }), /^## \[0\.2\.0\]/m);
});

test("1.7 the brief reads its stamp through the frozen reader: an old stamp earns the upgrade line, a current one does not", () => {
  const cwd = tmpRepo();
  run(["init"], { cwd });
  const statePath = path.join(cwd, ".conductor", "state.json");
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  state.pmVersion = "0.1.0";
  fs.writeFileSync(statePath, JSON.stringify(state, null, 2) + "\n");
  assert.match(runCombined(["brief"], { cwd }), /pm 0\.1\.0 → /);
  run(["upgrade"], { cwd });
  assert.doesNotMatch(runCombined(["brief"], { cwd }), /pm \d+\.\d+\.\d+ → /);
});

test("1.7 stampOfRecord is the frozen reader over a record held as a value", () => {
  assert.equal(stampOfRecord({ pmVersion: "0.9.0", epics: [] }, "0.0.0"), "0.9.0");
  assert.equal(stampOfRecord({ pmVersion: "0.9.0-rc.2" }, "0.0.0"), "0.9.0");
  assert.equal(stampOfRecord({ epics: [] }, "0.0.0"), "0.0.0");
  assert.equal(stampOfRecord({ version: 1 }, "0.0.0"), "0.0.0", "the schema counter is not the stamp");
  assert.equal(stampOfRecord(null, "fallback"), "fallback");
  const circular = {}; circular.self = circular;
  assert.equal(stampOfRecord(circular, "fallback"), "fallback", "an unserialisable value never throws");
});
