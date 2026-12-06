// scripts/test/assert/pm-paths-sites.test.mjs
// openspec-2-compat 2.4 (pm-paths-resolver, "Every record-path call site routes through the resolver", kind A). The nine filesystem
// sites that built a record path with path.join now go through pm-paths.mjs; this file pins the PATH each one answers, because the
// sweep (sweeps/pm-paths.test.mjs) proves only that the literal is gone, not that the replacement names the same file. Each expectation
// is the path the engine built before the move, typed out: a wrong artifact name in store.mjs's pathOf would otherwise pass every
// other test (three such names survived a mutation run before this file existed).

import "../fixtures/assert-git-shim.mjs";
import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ARTIFACT, diskStore } from "../../lib/store.mjs";
import { commitObservePath } from "../../lib/commit-watch.mjs";
import { spendDir } from "../../lib/spend-tree.mjs";
import { activityDir } from "../../lib/activity-log.mjs";
import { candidates } from "../../lib/purge-logs.mjs";
import { rootDivergence } from "../../lib/constants.mjs";
import { tmpRepo } from "../fixtures/helpers.mjs";
import { withAssertInvocation } from "../fixtures/assert-harness.mjs";
import { installedInvocation, setInvocation } from "../../lib/invocation.mjs";

test("2.4 the disk store resolves every artifact to the file it always did", () => {
  const root = tmpRepo();
  const store = diskStore({ cwd: root, root, env: { ...process.env }, argv: ["node", "conductor.mjs"] });
  const expected = {
    [ARTIFACT.RECORD]: ".conductor/state.json",
    [ARTIFACT.RENDER_STAMP]: ".conductor/render-stamp.json",
    [ARTIFACT.DETOURS_LOG]: ".conductor/detours.log",
    [ARTIFACT.WRITE_CONFLICTS_LOG]: ".conductor/write-conflicts.log",
    [ARTIFACT.WRITE_CONFLICTS_LATCH]: ".conductor/write-conflicts.latch",
    [ARTIFACT.HONCHO_MEMORIES_LOG]: ".conductor/honcho-memories.log",
    [ARTIFACT.BRIEF]: ".conductor/brief.txt",
    [ARTIFACT.SESSION_CLAIM]: ".conductor/session-claim.json",
    [ARTIFACT.PROJECT_MD]: "PROJECT.md",
    [`${ARTIFACT.ACTIVITY_PREFIX}2026-01-01T00-00-00.jsonl`]: ".conductor/activity/2026-01-01T00-00-00.jsonl",
    [`${ARTIFACT.SPEND_PREFIX}timeline.jsonl`]: ".conductor/spend/timeline.jsonl",
  };
  for (const [name, rel] of Object.entries(expected)) assert.equal(store.resolve(name), path.join(root, rel), name);
  assert.equal(Object.keys(expected).length, Object.keys(ARTIFACT).length, "every ARTIFACT name is covered (a prefix by one segment under it)");
});

test("2.4 the commit-observe file, the spend directory and the activity directory sit under the record directory", async () => {
  assert.equal(commitObservePath("/r"), "/r/.conductor/commit-observe.json");
  assert.equal(spendDir("/r"), "/r/.conductor/spend");
  assert.equal(await withAssertInvocation("/inv", () => activityDir()), "/inv/.conductor/activity");
});

test("2.4 purge-logs looks in the repository CLAUDE_PROJECT_DIR names, not the working directory", () => {
  const project = tmpRepo();
  const elsewhere = tmpRepo();
  for (const [dir, row] of [[project, "row\n"], [elsewhere, "other\n"]]) {
    fs.mkdirSync(path.join(dir, ".conductor"), { recursive: true });
    fs.writeFileSync(path.join(dir, ".conductor", "detours.log"), row);
  }
  const prev = installedInvocation();
  // The working directory and CLAUDE_PROJECT_DIR DIFFER, which is the case a hook launched from another directory produces.
  setInvocation({ cwd: elsewhere, root: project, env: { CLAUDE_PROJECT_DIR: project }, argv: ["node", "conductor.mjs"],
    stdin: { read: () => "", isTTY: false }, stdout: { write: () => true }, stderr: { write: () => true } });
  try {
    assert.deepEqual(candidates("detours").map((f) => f.path), [path.join(project, ".conductor", "detours.log")]);
  } finally { setInvocation(prev); }
});

test("2.4 the root-divergence probe asks whether the CURRENT directory holds a record directory", () => {
  const target = tmpRepo();
  const here = tmpRepo();
  assert.equal(rootDivergence({ env: { CLAUDE_PROJECT_DIR: target }, cwd: here }), null, "no record directory here: nothing to warn about");
  fs.mkdirSync(path.join(here, ".conductor"));
  const d = rootDivergence({ env: { CLAUDE_PROJECT_DIR: target }, cwd: here });
  assert.deepEqual(d, { target: fs.realpathSync(target), cwd: fs.realpathSync(here) });
});
