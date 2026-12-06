// scripts/test/assert/history-fixtures.test.mjs
// openspec-2-compat 1.5 (history-fixtures). THE ASSERTION-RUNG TWIN of scripts/test/functional/history-fixtures.test.mjs (same id).
// Every committed fixture, historical and hand-built, is read as BYTES from scripts/test/fixtures/history/ and put through the
// frozen stamp reader and the current migration chain in-process: no process, no git. The functional twin runs the real `upgrade`.

import assert from "node:assert/strict";
import { test } from "node:test";
import { shapeProblem } from "../../lib/store.mjs";
import { pluginVersion } from "../../lib/plugin-meta.mjs";
import { cmpVer, readVersionField } from "../../lib/version-field.mjs";
import { applyMigrations } from "../../lib/migrations.mjs";
import { withAssertInvocation } from "../fixtures/assert-harness.mjs";
import {
  CURRENT_TOKEN, blockFor, fixtureNames, fixtureText, goldenText, migrateFixture, readGolden, stampedOf,
} from "../fixtures/history-harness.mjs";

const VIRTUAL_ROOT = "/pm-history-test/no-such-directory";
/** The default-tier budget task 1.6 enforces: this whole file may add at most 2 seconds to every commit (measured in harness-cost.txt,
 *  where it is about 0.2 s). Taken at module evaluation, after the imports, so it covers every test below. */
const BUDGET_MS = 2000;
const STARTED = performance.now();
const names = fixtureNames();
const versions = names.filter((n) => /^\d+\.\d+\.\d+$/.test(n));
const rich = names.filter((n) => n.startsWith("rich-"));

/** The reader's answer for each HAND-BUILT fixture, written out by hand so it is not derived from the file under test. */
const RICH_STAMPS = {
  "rich-0.2.0-empty-epic-list-no-stamp": { kind: "absent" },
  "rich-0.2.0-lanes-and-links": { kind: "absent" },
  "rich-0.4.1-colon-links-with-reasons": { kind: "ok", version: "0.4.1" },
  "rich-0.23.1-no-platform": { kind: "ok", version: "0.23.1" },
  "rich-0.26.0-github-tracker-archived-mix": { kind: "ok", version: "0.26.0" },
  "rich-0.26.0-jira-tracker": { kind: "ok", version: "0.26.0" },
  "rich-0.27.0-archived-no-completed-at": { kind: "ok", version: "0.26.1" },
  "rich-0.31.0-archive-backfill": { kind: "ok", version: "0.31.0" },
  "rich-0.39.0-no-created-at": { kind: "ok", version: "0.39.0" },
  "rich-0.40.0-stamp-with-suffix": { kind: "ok", version: "0.40.0" },
  "rich-0.43.0-keyless-may-invalidate": { kind: "ok", version: "0.43.0" },
  "rich-0.50.0-detour-stack-and-releases": { kind: "ok", version: "0.50.0" },
  "rich-0.53.0-unnumbered-with-trackers": { kind: "ok", version: "0.53.0" },
  "rich-0.55.0-numbered-counter-behind": { kind: "ok", version: "0.55.0" },
  "rich-0.56.0-full-current-shape": { kind: "ok", version: "0.56.0" },
};

test("history-fixtures: the committed set is the 72 historical versions plus the hand-built ones", () => {
  assert.ok(versions.length >= 72, `expected at least 72 historical fixtures, found ${versions.length}`);
  assert.equal(versions[0], "0.2.0");
  assert.ok(versions.includes("0.56.0") && versions.includes("0.57.0"));
  assert.ok(!versions.includes("0.54.0"), "0.54.0 was retired and never shipped");
  assert.deepEqual([...versions].sort(cmpVer), versions, "fixtureNames lists versions oldest first");
  assert.deepEqual(rich, Object.keys(RICH_STAMPS).sort(), "the hand-built set and its pinned stamp table are the same list");
  assert.ok(rich.length >= 15);
});

test("history-fixtures: the reader's answer is pinned per fixture, with 0.2.0 as absent", () => {
  for (const v of versions) {
    const want = v === "0.2.0" ? { kind: "absent" } : { kind: "ok", version: v };
    assert.deepEqual(readVersionField(fixtureText(v)), want, `${v}: the stamp a historical engine's init wrote`);
  }
  for (const r of rich) assert.deepEqual(readVersionField(fixtureText(r)), RICH_STAMPS[r], `${r}: pinned by hand`);
});

test("history-fixtures: every historical version has its rules file, content-addressed", () => {
  for (const v of versions) {
    const block = blockFor(v);
    assert.ok(block && block.includes("pm-conductor rules"), `${v}: no CLAUDE.md with a managed block is committed for it`);
  }
});

/** THE golden comparison, shared by the every-fixture test and the one-byte test: `golden` defaults to the committed file. */
const checkGolden = (name, state, golden = readGolden(name)) =>
  assert.equal(goldenText(state), golden, `${name}: the migrated state differs from its golden (regenerate with generate.mjs --update-golden and review the diff)`);

test("history-fixtures: each fixture migrates to the current release, passes shapeProblem, equals its golden", async () => {
  const current = pluginVersion();
  assert.ok(current, "the plugin's own version is readable");
  for (const name of names) {
    const { state } = await migrateFixture(fixtureText(name));
    assert.equal(state.pmVersion, current, `${name}: does not reach the current pmVersion`);
    assert.equal(shapeProblem(state), null, `${name}: the migrated state fails shapeProblem`);
    checkGolden(name, state);
  }
});

test("history-fixtures: a second application to a migrated state changes nothing", async () => {
  const current = pluginVersion();
  for (const name of names) {
    const { state } = await migrateFixture(fixtureText(name));
    const once = structuredClone(state);
    const { applied } = await withAssertInvocation(VIRTUAL_ROOT, () => applyMigrations(state, current));
    assert.equal(applied, 0, `${name}: a second pass ran ${applied} migration(s)`);
    assert.deepEqual(state, once, `${name}: a second pass changed the state`);
  }
});

test("history-fixtures: the chain that ran is the one the stamp implies (stamp absent runs every migration)", async () => {
  const { applied, stamped } = await migrateFixture(fixtureText("0.2.0"));
  assert.equal(stamped, "0.0.0");
  assert.ok(applied >= 8);
  const latest = await migrateFixture(fixtureText("0.57.0"));
  assert.equal(latest.applied, 0, "a fixture already at the newest migration release runs none");
  assert.equal(stampedOf('{"pmVersion":"0.40.0"}'), "0.40.0");
});

test("history-fixtures: a golden that differs by one byte is a failure that names its fixture", async () => {
  const name = rich[0];
  const { state } = await migrateFixture(fixtureText(name));
  const golden = readGolden(name);
  const flipped = golden.slice(0, 20) + (golden[20] === "x" ? "y" : "x") + golden.slice(21);
  assert.notEqual(goldenText(state), flipped);
  assert.doesNotThrow(() => checkGolden(name, state, golden), "the unmutated golden passes the same comparison");
  assert.throws(() => checkGolden(name, state, flipped), (e) => e.name === "AssertionError" && e.message.includes(name), "one flipped byte fails and the failure names its fixture");
  assert.ok(goldenText(state).includes("pmVersion") === false || goldenText(state).includes(CURRENT_TOKEN), "the stamp is a token, so a release bump moves no golden");
});

test("history-fixtures: the whole assertion-rung twin stays inside its 2 s default-tier budget", () => {
  const spent = performance.now() - STARTED;
  assert.ok(spent < BUDGET_MS, `the twin has spent ${Math.round(spent)} ms, over its ${BUDGET_MS} ms budget; shrink a fixture or move work to the functional tier`);
});
