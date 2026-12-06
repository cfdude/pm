// scripts/test/unit/openspec-spawn-env.test.mjs
// openspec-2-compat 4.1 (openspec-2-support, "Every engine spawn of openspec runs with telemetry and update checks off").
// UNIT rung: a VALUE over the spawn env. verification-2x.txt item 8 measured that OPENSPEC_NO_UPDATE_CHECK=1 ALONE still calls the telemetry
// endpoint (https://edge.openspec.dev/batch/) and that OPENSPEC_TELEMETRY=0 or DO_NOT_TRACK=1 each stop it, so all three stay set.

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import * as toolCurrency from "../../lib/tool-currency.mjs";

const { openspecSpawnEnv } = toolCurrency;

unitTest("4.1 the old export name does not exist (no alias)", () => {
  assert.equal(toolCurrency.validateSpawnEnv, undefined);
  assert.equal(typeof openspecSpawnEnv, "function");
});

unitTest("4.1 all three variables are set over any input, and the input is unmodified", () => {
  const input = { PATH: "/bin", OPENSPEC_TELEMETRY: "1", DO_NOT_TRACK: "0" };
  const env = openspecSpawnEnv(input);
  assert.equal(env.OPENSPEC_TELEMETRY, "0");
  assert.equal(env.DO_NOT_TRACK, "1");
  assert.equal(env.OPENSPEC_NO_UPDATE_CHECK, "1");
  assert.equal(env.PATH, "/bin", "the rest of the environment is passed through");
  assert.deepEqual(input, { PATH: "/bin", OPENSPEC_TELEMETRY: "1", DO_NOT_TRACK: "0" }, "the input object is untouched");
  assert.notEqual(env, input, "a copy, not the caller's object");
});

unitTest("4.1 an update-check value the caller held is overridden", () => {
  assert.equal(openspecSpawnEnv({ OPENSPEC_NO_UPDATE_CHECK: "0" }).OPENSPEC_NO_UPDATE_CHECK, "1");
});

unitTest("4.1 an empty env gets exactly the three variables", () => {
  assert.deepEqual(openspecSpawnEnv({}), { OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" });
});
