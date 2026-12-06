// scripts/test/unit/apply-migrations.test.mjs
// openspec-2-compat 1.3 (history-fixtures, "Migrations run through one exported function"). `applyMigrations(state, stamped)` is the
// loop `upgrade` runs, extracted so the history harness can drive it over a state VALUE. Pure over the value it is given.

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import { withAssertInvocation } from "../fixtures/assert-harness.mjs";
import { MIGRATION_RELEASES, applyMigrations } from "../../lib/migrations.mjs";

const VIRTUAL_ROOT = "/pm-unit-rung/no-such-directory";
const CURRENT = "9.9.9";

/** A state every migration has something to do to: an epic with no lane and a colon-string link, an archived epic with no
 *  disposition, a tracker with no direction, and no platform stamp. */
const legacy = () => ({
  version: 1, active: null, detourStack: [],
  tracker: { system: "github-issues" },
  epics: [
    { id: "a", title: "A", status: "queued", priority: "P2", links: ["relates-to:b:why"], createdAt: "2026-01-01T00:00:00.000Z" },
    { id: "b", title: "B", status: "archived", priority: "P2", links: [], completedAt: "2026-02-02T00:00:00.000Z", createdAt: "2026-01-02T00:00:00.000Z" },
  ],
});

const apply = (state, stamped) => withAssertInvocation(VIRTUAL_ROOT, () => applyMigrations(state, stamped));

unitTest("applyMigrations: runs every migration above the stamp and reports how many", async () => {
  const state = legacy();
  const { applied } = await apply(state, "0.0.0");
  assert.equal(applied, MIGRATION_RELEASES.length);
  assert.ok(applied >= 8, "the chain holds at least the eight releases that exist today");
  assert.equal(state.epics[0].lane, "openspec", "0.3.0 stamped the lane");
  assert.equal(state.platform, "claude-code", "0.24.0 stamped the platform");
  assert.equal(state.tracker.direction, "inward", "0.27.0 stamped the tracker direction");
  assert.equal(state.epics[1].disposition.recordedAt, "2026-02-02T00:00:00.000Z", "0.27.0 stamped the archived outcome");
  assert.equal(typeof state.epics[0].number, "number", "0.55.0 numbered the epic");
});

unitTest("applyMigrations: skips migrations at or below the stamp", async () => {
  const state = legacy();
  const { applied } = await apply(state, "0.27.0");
  assert.equal(applied, MIGRATION_RELEASES.filter((r) => r.localeCompare("0.27.0", undefined, { numeric: true }) > 0).length);
  assert.equal(state.epics[0].lane, undefined, "0.3.0 is at or below the stamp, so it did not run");
});

unitTest("applyMigrations: a second application to its own output changes nothing", async () => {
  const state = legacy();
  await apply(state, "0.0.0");
  const once = structuredClone(state);
  state.pmVersion = CURRENT;
  const second = await apply(state, CURRENT);
  assert.equal(second.applied, 0);
  assert.deepEqual(state, { ...once, pmVersion: CURRENT });
});

unitTest("applyMigrations: re-running the WHOLE chain over its own output is still a no-op (each migration is idempotent)", async () => {
  const state = legacy();
  await apply(state, "0.0.0");
  const once = structuredClone(state);
  await apply(state, "0.0.0");
  assert.deepEqual(state, once);
});

unitTest("applyMigrations: MIGRATIONS entries are never removed or reordered (the first eight releases are pinned; later ones append)", () => {
  assert.deepEqual(MIGRATION_RELEASES.slice(0, 8),
    ["0.3.0", "0.5.0", "0.24.0", "0.27.0", "0.32.0", "0.40.0", "0.44.0", "0.55.0"]);
});
