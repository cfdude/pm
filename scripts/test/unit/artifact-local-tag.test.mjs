// scripts/test/unit/artifact-local-tag.test.mjs
// openspec-2-compat 2.8 (pm-paths-resolver, "The local tag has no effect"). Which record artifacts are MACHINE-LOCAL, as data beside the
// ARTIFACT names, with NO effect on any path, write or git-ignore treatment. The tag exists so a later release can say "these are
// not shared" from one place; this release only records it and pins that recording it changed nothing.
//
// The tag cannot sit INSIDE an ARTIFACT entry (the entries are the name strings every caller uses as a value), so it is a side table keyed by
// name. `commit-observe.json` is not an ARTIFACT (commit-watch.mjs names it), so it is tagged by its file name, pinned equal to
// COMMIT_OBSERVE_FILE below.

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import { ARTIFACT, ARTIFACT_LOCAL, isLocalArtifact } from "../../lib/store.mjs";
import { ENGINE_IGNORED } from "../../lib/subcommands.mjs";
import { COMMIT_OBSERVE_FILE } from "../../lib/commit-watch.mjs";
import { repoRel } from "../../lib/pm-paths.mjs";

const LOCAL = [
  ARTIFACT.DETOURS_LOG, ARTIFACT.WRITE_CONFLICTS_LOG, ARTIFACT.WRITE_CONFLICTS_LATCH, ARTIFACT.HONCHO_MEMORIES_LOG, ARTIFACT.BRIEF,
  ARTIFACT.SESSION_CLAIM, ARTIFACT.ACTIVITY_PREFIX, ARTIFACT.SPEND_PREFIX, "commit-observe.json",
];
const SHARED = [ARTIFACT.RECORD, ARTIFACT.RENDER_STAMP, ARTIFACT.PROJECT_MD];

/** Does the ignore line `entry` cover the repo-relative path `rel`? An exact line, a directory line, or a trailing-`*` glob. */
const covers = (entry, rel) => entry === rel || (entry.endsWith("/") && rel.startsWith(entry)) || (entry.endsWith("*") && rel.startsWith(entry.slice(0, -1)));
const ignored = (name) => ENGINE_IGNORED.some((entry) => covers(entry, repoRel(name)));

unitTest("the local tag names exactly the machine-local artifacts", () => {
  assert.deepEqual([...Object.keys(ARTIFACT_LOCAL)].sort(), [...LOCAL].sort());
  assert.ok(Object.values(ARTIFACT_LOCAL).every((v) => v === true));
  assert.ok(Object.isFrozen(ARTIFACT_LOCAL));
});

unitTest("isLocalArtifact answers for a name, and for a segment under a local prefix", () => {
  for (const name of LOCAL) assert.equal(isLocalArtifact(name), true, name);
  assert.equal(isLocalArtifact(`${ARTIFACT.ACTIVITY_PREFIX}2026-01-01T00-00-00.jsonl`), true);
  assert.equal(isLocalArtifact(`${ARTIFACT.SPEND_PREFIX}timeline.jsonl`), true);
  for (const name of SHARED) assert.equal(isLocalArtifact(name), false, name);
  assert.equal(isLocalArtifact("state.json.bak"), false, "a look-alike is not tagged");
  assert.equal(isLocalArtifact("activityx/y"), false, "a prefix is matched whole");
});

unitTest("the tag agrees with the git-ignore list: every local artifact is ignored and no shared one is", () => {
  for (const name of LOCAL) assert.ok(ignored(name), `${name} is tagged local but no ENGINE_IGNORED line covers ${repoRel(name)}`);
  for (const name of SHARED.filter((n) => n !== ARTIFACT.PROJECT_MD)) assert.ok(!ignored(name), `${name} is shared yet ignored`);
});

unitTest("the tag changes nothing it sits beside: ARTIFACT is still name strings, and commit-observe's name is commit-watch's", () => {
  assert.ok(Object.values(ARTIFACT).every((v) => typeof v === "string"));
  assert.equal(Object.keys(ARTIFACT).length, 11);
  assert.equal(COMMIT_OBSERVE_FILE, "commit-observe.json");
});
