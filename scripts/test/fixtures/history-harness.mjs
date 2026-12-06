// scripts/test/fixtures/history-harness.mjs
// SHARED BY THE HISTORY HARNESS (openspec-2-compat 1.4-1.6) and its generator. One place that knows how to list the committed
// fixtures under scripts/test/fixtures/history/, run one through the CURRENT migration chain, and normalise the result for
// comparison with its golden. The assertion-rung twin and `generate.mjs --update-golden` both go through `migrateFixture`, so
// a golden can only ever be what the twin computes.
//
// FIXTURE LAYOUT (committed; see generate.mjs for how they are produced):
//   history/<version>/state.json         the state a historical engine's own `init` wrote (72 of them, 0.2.0 to 0.57.0)
//   history/blocks/<hash>/CLAUDE.md     the CLAUDE.md that engine wrote, content-addressed (25 distinct files across the 72). The file is
//                                        named CLAUDE.md because certify derives the functional subject from file NAMES a test spells
//   history/blocks.json                  { "<version>": "<hash>" }
//   history/rich-<tag>/state.json        hand-built states with epics, links, trackers and detours, one per migration-bearing shape
//   history/expected/<name>.state.json   the golden: the fixture migrated to the current release, normalised

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyMigrations } from "../../lib/migrations.mjs";
import { pluginVersion } from "../../lib/plugin-meta.mjs";
import { readVersionField, cmpVer } from "../../lib/version-field.mjs";

export const HISTORY_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "history");
export const EXPECTED_DIR = path.join(HISTORY_DIR, "expected");
const VIRTUAL_ROOT = "/pm-history-harness/no-such-directory";
export const CURRENT_TOKEN = "<current>";
export const MIGRATION_TIME_TOKEN = "<migration-time>";

/** Every fixture name, historical versions oldest first, then the rich ones alphabetically. */
export function fixtureNames() {
  const dirs = fs.readdirSync(HISTORY_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(HISTORY_DIR, d.name, "state.json"))).map((d) => d.name);
  const versions = dirs.filter((n) => /^\d+\.\d+\.\d+$/.test(n)).sort(cmpVer);
  const rich = dirs.filter((n) => n.startsWith("rich-")).sort();
  return [...versions, ...rich];
}

export const blockFor = (name) => {
  const map = JSON.parse(fs.readFileSync(path.join(HISTORY_DIR, "blocks.json"), "utf8"));
  const hash = map[name];
  return hash ? fs.readFileSync(path.join(HISTORY_DIR, "blocks", hash, "CLAUDE.md"), "utf8") : null;
};
export const fixtureText = (name) => fs.readFileSync(path.join(HISTORY_DIR, name, "state.json"), "utf8");
export const goldenPath = (name) => path.join(EXPECTED_DIR, `${name}.state.json`);
export const readGolden = (name) => fs.readFileSync(goldenPath(name), "utf8");

/** The stamp the migration gate acts on: the frozen reader's answer, with absent as 0.0.0. */
export function stampedOf(text) {
  const r = readVersionField(text);
  return r.kind === "ok" ? r.version : "0.0.0";
}

/** One fixture through the CURRENT migration chain and the version stamp, exactly as `upgrade` does between its read and its
 *  save (the heals `upgrade` runs after the chain are covered by the functional twin). Returns the migrated state value. */
export async function migrateFixture(text) {
  // IMPORTED HERE, NOT AT THE TOP: assert-harness installs a PATH shim that makes `git` unusable, and the functional twin of this
  // harness imports this module for its fixture accessors and needs the real git. Only the in-process migration needs the double.
  const { withAssertInvocation } = await import("./assert-harness.mjs");
  const state = JSON.parse(text);
  const stamped = stampedOf(text);
  const { applied } = await withAssertInvocation(VIRTUAL_ROOT, () => applyMigrations(state, stamped));
  const current = pluginVersion();
  if (current) state.pmVersion = current;
  return { state, applied, stamped };
}

/** Volatile fields replaced by tokens so a golden does not move with the clock or the release bump: the version stamp (the
 *  assertion that it IS the current version is separate) and a migration-stamped `recordedAt` the migration took from `now`. */
export function normalise(state) {
  const out = structuredClone(state);
  if (typeof out.pmVersion === "string") out.pmVersion = CURRENT_TOKEN;
  for (const e of Array.isArray(out.epics) ? out.epics : []) {
    const d = e && e.disposition;
    if (d && d.recordedBy === "migration" && d.recordedAt !== e.completedAt) d.recordedAt = MIGRATION_TIME_TOKEN;
  }
  return out;
}

export const goldenText = (state) => JSON.stringify(normalise(state), null, 2) + "\n";
