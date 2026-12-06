// scripts/test/sweeps/openspec-spawn-env.test.mjs
// openspec-2-compat 4.2 (openspec-2-support, "A spawn with a raw env fails the sweep" and "Two spawn sites only").
// Every `execFileSync("openspec"` in the engine passes `env: openspecSpawnEnv(`, and there are exactly two such sites (validate and
// `--version`). Derived with fixtures/spawn-derivation.mjs, which reads the module's own import bindings, so an aliased
// `execFileSync` is still seen. A spawn that passes `currentEnv()` raw, or no `env` at all, leaks OpenSpec's telemetry (verification-2x.txt item 8).

import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSites } from "../fixtures/spawn-derivation.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const LIB = path.join(REPO, "scripts", "lib");

/** The source text of a call, from its opening parenthesis to the matching close (string and template literals skipped). */
function callText(src, site) {
  let i = site.index + site.call.length;       // just past the opening `(`
  let depth = 1;
  const start = i;
  for (; i < src.length && depth > 0; i++) {
    const c = src[i];
    if (c === '"' || c === "'" || c === "`") {
      for (i++; i < src.length && src[i] !== c; i++) if (src[i] === "\\") i++;
    } else if (c === "(") depth++;
    else if (c === ")") depth--;
  }
  return src.slice(start, i);
}

/** Every spawn of the `openspec` program in a source: `{ line, ok }`, `ok` meaning its call passes `env: openspecSpawnEnv(`. */
export function openspecSpawns(src) {
  return spawnSites(src)
    .filter((s) => /^["']openspec["']$/.test(s.arg))
    .map((s) => ({ line: src.slice(0, s.index).split("\n").length, ok: /\benv\s*:\s*openspecSpawnEnv\s*\(/.test(callText(src, s)) }));
}

const files = () => fs.readdirSync(LIB).filter((f) => f.endsWith(".mjs")).map((f) => `scripts/lib/${f}`)
  .concat(["scripts/conductor.mjs"]);

test("4.2 every execFileSync(\"openspec\" in the engine passes env: openspecSpawnEnv(", () => {
  const bad = [];
  for (const rel of files()) {
    for (const s of openspecSpawns(fs.readFileSync(path.join(REPO, rel), "utf8"))) if (!s.ok) bad.push(`${rel}:${s.line}`);
  }
  assert.deepEqual(bad, [], `an openspec spawn without env: openspecSpawnEnv( leaks telemetry: ${bad.join(", ")}`);
});

test("4.2 the engine spawns openspec at exactly two sites, both in tool-currency.mjs, and never update, init or version --check", () => {
  const sites = [];
  for (const rel of files()) {
    const src = fs.readFileSync(path.join(REPO, rel), "utf8");
    for (const s of spawnSites(src)) if (/^["']openspec["']$/.test(s.arg)) sites.push({ rel, argv: callText(src, s) });
  }
  assert.equal(sites.length, 2, `expected two openspec spawn sites, found ${sites.map((s) => s.rel).join(", ")}`);
  assert.ok(sites.every((s) => s.rel === "scripts/lib/tool-currency.mjs"));
  for (const s of sites) assert.doesNotMatch(s.argv.split("{")[0], /"(update|init|version)"/, "no update, init or version --check argv");
});

test("4.2 the sweep DISCRIMINATES: a raw currentEnv(), no env, and an aliased spawner are found; a compliant call passes", () => {
  const imp = 'import { execFileSync } from "node:child_process";\n';
  assert.deepEqual(openspecSpawns(imp + 'execFileSync("openspec", ["--version"], { env: openspecSpawnEnv(currentEnv()) });').map((s) => s.ok), [true]);
  assert.deepEqual(openspecSpawns(imp + 'execFileSync("openspec", ["--version"], { env: currentEnv() });').map((s) => s.ok), [false]);
  assert.deepEqual(openspecSpawns(imp + 'execFileSync("openspec", ["--version"], { cwd: "." });').map((s) => s.ok), [false]);
  assert.deepEqual(openspecSpawns('import { execFileSync as run } from "node:child_process";\nrun("openspec", ["x"], { env: currentEnv() });').map((s) => s.ok), [false]);
  assert.deepEqual(openspecSpawns(imp + 'execFileSync("git", ["status"], { env: currentEnv() });'), [], "another program is not an openspec spawn");
});
