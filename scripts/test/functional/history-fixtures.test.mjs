// scripts/test/functional/history-fixtures.test.mjs
// openspec-2-compat 1.6 (history-fixtures, "The real run is triggered and has an assertion twin of the same id"). THE REAL RUN:
// every committed fixture (72 historical versions and the hand-built ones) becomes a committed temp repository, the real
// `conductor.mjs upgrade` runs over it twice through the real git, and `verify-state` must pass. Its assertion-rung twin of the same
// id is scripts/test/assert/history-fixtures.test.mjs, which runs the same fixtures through `applyMigrations` in-process on every commit.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { run, runCombined, tmpRepo } from "../fixtures/functional-harness.mjs";
import { shapeProblem } from "../../lib/store.mjs";
import { pluginVersion } from "../../lib/plugin-meta.mjs";
import { blockFor, fixtureNames, fixtureText } from "../fixtures/history-harness.mjs";

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });

/** A committed repository holding exactly what a historical engine's `init` (or a hand-built state) left behind. */
function fixtureRepo(name) {
  const cwd = tmpRepo();
  fs.mkdirSync(path.join(cwd, ".conductor"), { recursive: true });
  fs.writeFileSync(path.join(cwd, ".conductor", "state.json"), fixtureText(name));
  const claude = blockFor(name);
  if (claude !== null) fs.writeFileSync(path.join(cwd, "CLAUDE.md"), claude);
  git(cwd, "init", "-q", "-b", "main");
  git(cwd, "config", "user.email", "t@e.com");
  git(cwd, "config", "user.name", "T");
  git(cwd, "add", "-A");
  git(cwd, "commit", "-q", "-m", "baseline");
  return cwd;
}

test("history-fixtures: the committed fixture set is not silently shrunk (72 historical versions plus the hand-built ones)", () => {
  assert.ok(fixtureNames().length >= 87, `expected at least 87 fixtures, found ${fixtureNames().length}`);
});

for (const name of fixtureNames()) {
  test(`history-fixtures: ${name} upgrades twice and the second run is diff-empty, then verify-state passes`, () => {
    const cwd = fixtureRepo(name);
    const current = pluginVersion();

    runCombined(["upgrade"], { cwd });
    const state = JSON.parse(fs.readFileSync(path.join(cwd, ".conductor", "state.json"), "utf8"));
    assert.equal(state.pmVersion, current, `${name}: the first upgrade did not reach the current pmVersion`);
    assert.equal(shapeProblem(state), null, `${name}: the upgraded state fails shapeProblem`);

    git(cwd, "add", "-A");
    git(cwd, "commit", "-q", "-m", "chore(pm): upgrade conductor");
    runCombined(["upgrade"], { cwd });
    assert.equal(git(cwd, "status", "--porcelain"), "", `${name}: the second upgrade changed the tree`);

    run(["verify-state"], { cwd });
  });
}
