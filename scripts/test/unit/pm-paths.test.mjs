// scripts/test/unit/pm-paths.test.mjs
// openspec-2-compat 2.2 (pm-paths-resolver, "One module spells the record directory name"). Every export of pm-paths.mjs pinned to
// the value it must return, the constants.mjs wrappers pinned to the pre-refactor values, and the per-call root. `hasRecordDir`
// touches the filesystem, so its test is the assert rung's (assert/pm-paths.test.mjs).

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import { withAssertInvocation } from "../fixtures/assert-harness.mjs";
import {
  LAYOUT, readCandidates, recordDir, recordDirName, recordFile, recordPathRegex, repoRel,
} from "../../lib/pm-paths.mjs";
import {
  briefPath, conductorDir, detoursLog, renderStampPath, statePath, writeConflictsLog,
} from "../../lib/constants.mjs";

unitTest("pm-paths: the layout is frozen and its legacy list is empty", () => {
  assert.deepEqual(LAYOUT, { current: ".conductor", legacy: [] });
  assert.ok(Object.isFrozen(LAYOUT) && Object.isFrozen(LAYOUT.legacy));
  assert.equal(recordDirName(), ".conductor");
});

unitTest("pm-paths: recordDir and recordFile are the paths the engine always built", () => {
  assert.equal(recordDir("/r"), "/r/.conductor");
  assert.equal(recordFile("/r", "state.json"), "/r/.conductor/state.json");
  assert.equal(recordFile("/r", "activity/2026-01-01.jsonl"), "/r/.conductor/activity/2026-01-01.jsonl");
  assert.equal(recordFile("/r", "spend"), "/r/.conductor/spend");
});

unitTest("pm-paths: repoRel is relative text with a forward slash, a trailing slash and a glob kept", () => {
  const table = [
    [["state.json"], ".conductor/state.json"],
    [["render-stamp.json"], ".conductor/render-stamp.json"],
    [["activity/"], ".conductor/activity/"],
    [["spend/"], ".conductor/spend/"],
    [["commit-observe.json*"], ".conductor/commit-observe.json*"],
    [["state.json.lock*"], ".conductor/state.json.lock*"],
    [[], ".conductor/"],
    [[""], ".conductor/"],
  ];
  for (const [args, expected] of table) assert.equal(repoRel(...args), expected, JSON.stringify(args));
});

unitTest("pm-paths: recordPathRegex has the gate-guard's exact source and matches the same arguments", () => {
  const re = recordPathRegex();
  assert.equal(re.source, "(^|\\/)\\.conductor(\\*|\\/(state\\.json\\*?|\\*))?\\/?$");
  assert.equal(re.flags, "");
  for (const yes of [".conductor", ".conductor/", ".conductor/state.json", "./.conductor/state.json", "/a/b/.conductor/*", ".conductor*",
    ".conductor/state.json*", "sub/.conductor/"]) assert.ok(re.test(yes), `${yes} names the record`);
  for (const no of [".conductor/state.json.lock", ".conductor/state.json.*", ".conductorx", "x.conductor", ".conductor/brief.txt", "conductor",
    "xconductor/state.json"]) assert.ok(!re.test(no), `${no} does not`);
});

unitTest("pm-paths: readCandidates is the current path alone while the layout has no legacy folder", () => {
  assert.deepEqual(readCandidates("/r", "state.json"), ["/r/.conductor/state.json"]);
});

unitTest("pm-paths: the root is per call, so two roots in one process each get their own result", () => {
  assert.equal(recordDir("/one"), "/one/.conductor");
  assert.equal(recordDir("/two"), "/two/.conductor");
  assert.equal(recordFile("/one", "state.json"), "/one/.conductor/state.json");
  assert.equal(recordFile("/two", "state.json"), "/two/.conductor/state.json");
  assert.deepEqual(readCandidates("/one", "a"), ["/one/.conductor/a"]);
  assert.deepEqual(readCandidates("/two", "a"), ["/two/.conductor/a"]);
});

unitTest("constants: the six path names are wrappers that keep their pre-refactor values and their invocation default", async () => {
  assert.equal(conductorDir("/r"), "/r/.conductor");
  assert.equal(statePath("/r"), "/r/.conductor/state.json");
  assert.equal(briefPath("/r"), "/r/.conductor/brief.txt");
  assert.equal(renderStampPath("/r"), "/r/.conductor/render-stamp.json");
  assert.equal(detoursLog("/r"), "/r/.conductor/detours.log");
  assert.equal(writeConflictsLog("/r"), "/r/.conductor/write-conflicts.log");
  // The default root is the CURRENT invocation's, read per call.
  assert.equal(await withAssertInvocation("/inv-a", () => statePath()), "/inv-a/.conductor/state.json");
  assert.equal(await withAssertInvocation("/inv-b", () => statePath()), "/inv-b/.conductor/state.json");
  assert.equal(await withAssertInvocation("/inv-b", () => conductorDir()), "/inv-b/.conductor");
});
