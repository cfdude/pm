#!/usr/bin/env node
// scripts/test/fixtures/history/generate.mjs
// THE HISTORY FIXTURE GENERATOR (openspec-2-compat 1.4, history-fixtures). RUN BY HAND, never in a default run,
// never from a test. Node built-ins only; it spawns git and tar, which is why it lives outside every test rung.
//
//   node scripts/test/fixtures/history/generate.mjs                 write the per-version fixtures (state.json, rules block)
//                                                                   from each historical engine's own `init`, then the goldens
//                                                                   for every fixture (hand-built rich-* ones are kept as they are)
//   node scripts/test/fixtures/history/generate.mjs --update-golden rewrite ONLY the goldens (expected/*.state.json) from the
//                                                                   committed fixtures; the single golden-regeneration mechanism
//   node scripts/test/fixtures/history/generate.mjs --out <dir>    write under <dir> instead of this directory (measurement)
//
// WHY ONCE. The expensive half is extracting an old engine per version with `git archive` and running its `init`. After that
// the harness needs only the CURRENT engine, so the output is committed and old engines are never needed again.
//
// WHICH COMMIT IS "VERSION v". This repo has no release tags; versions are derived from `plugin.json` history. A version's
// engine is the commit that FIRST carried it (the bump). That is the prototype's rule (plan.md "Fixtures from real history") and it
// is why the 0.2.0 fixture carries no `pmVersion`: the later 0.2.0 commits stamp it. The bump commit is often the first of its
// release, so the engine is not always that release's final form; every such shape is still a real state a repo once held, which
// is what a migration input is. The commit is fixed by history, so a re-run reproduces the same fixtures.
//
// ADDING A RELEASE. Run this after the bump to the new version: a new directory appears and no existing fixture changes (the diff
// shows it). Then `--update-golden` if a migration landed.

import { execFileSync, spawnSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..", "..", "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const outIdx = args.indexOf("--out");
const OUT = outIdx !== -1 ? path.resolve(args[outIdx + 1]) : HERE;

const git = (...a) => execFileSync("git", ["-C", REPO, ...a], { encoding: "utf8", maxBuffer: 1 << 28 }).trim();

/** [{version, engine}] oldest first: each version once, at the commit that first carried it. */
export function historyVersions() {
  const out = [];
  for (const sha of git("log", "--reverse", "--format=%H", "--", ".claude-plugin/plugin.json").split("\n").filter(Boolean)) {
    let v = null;
    try { v = JSON.parse(git("show", `${sha}:.claude-plugin/plugin.json`)).version; } catch { /* no readable plugin.json here */ }
    if (v && !out.some((o) => o.version === v)) out.push({ version: v, engine: sha });
  }
  return out;
}

const hashOf = (text) => crypto.createHash("sha256").update(text).digest("hex").slice(0, 16);

/** Run one historical engine's `init` in a hermetic scratch repository; return the files it wrote. */
function initWith(engineSha) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "pm-history-"));
  try {
    const eng = path.join(root, "engine"), repo = path.join(root, "repo");
    fs.mkdirSync(eng); fs.mkdirSync(repo);
    const tar = path.join(root, "engine.tar");
    execFileSync("git", ["-C", REPO, "archive", "--format=tar", "-o", tar, engineSha]);
    execFileSync("tar", ["-xf", tar, "-C", eng]);
    execFileSync("git", ["init", "-q", repo]);
    const env = {
      PATH: process.env.PATH, HOME: root, GIT_CONFIG_GLOBAL: "/dev/null", GIT_CONFIG_SYSTEM: "/dev/null",
      CLAUDE_PLUGIN_ROOT: eng, CLAUDE_PROJECT_DIR: repo, PM_CACHE_ROOT: path.join(root, "no-cache"),
    };
    const r = spawnSync("node", [path.join(eng, "scripts", "conductor.mjs"), "init"], { cwd: repo, env, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`init failed at ${engineSha}: ${r.stderr || r.stdout}`);
    const read = (p) => (fs.existsSync(path.join(repo, p)) ? fs.readFileSync(path.join(repo, p), "utf8") : null);
    return { state: read(".conductor/state.json"), claude: read("CLAUDE.md") };
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}

async function writeFixtures() {
  const versions = historyVersions();
  fs.mkdirSync(path.join(OUT, "blocks"), { recursive: true });
  const blocks = {};
  for (const v of versions) {
    const got = initWith(v.engine);
    if (!got.state) throw new Error(`${v.version}: init wrote no .conductor/state.json`);
    const dir = path.join(OUT, v.version);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "state.json"), got.state);
    if (got.claude !== null) {
      const h = hashOf(got.claude);
      fs.mkdirSync(path.join(OUT, "blocks", h), { recursive: true });
      fs.writeFileSync(path.join(OUT, "blocks", h, "CLAUDE.md"), got.claude);
      blocks[v.version] = h;
    }
    process.stdout.write(`${v.version} ${v.engine.slice(0, 8)} state=${got.state.length}B claude=${got.claude === null ? "none" : got.claude.length + "B"}\n`);
  }
  fs.writeFileSync(path.join(OUT, "blocks.json"), JSON.stringify(blocks, null, 2) + "\n");
}

/** Rewrite the goldens from the committed fixtures through the CURRENT engine. The harness is imported only now: it installs a
 *  runtime guard that makes `git` unusable, and the fixture step above needs git. */
async function writeGoldens() {
  const h = await import("../history-harness.mjs");
  fs.mkdirSync(h.EXPECTED_DIR, { recursive: true });
  const dir = OUT === HERE ? h.HISTORY_DIR : OUT;
  const names = fs.readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(dir, d.name, "state.json"))).map((d) => d.name);
  for (const name of names) {
    const { state } = await h.migrateFixture(fs.readFileSync(path.join(dir, name, "state.json"), "utf8"));
    fs.writeFileSync(path.join(OUT === HERE ? h.EXPECTED_DIR : path.join(OUT, "expected"), `${name}.state.json`), h.goldenText(state));
  }
  process.stdout.write(`goldens: ${names.length} written\n`);
}

async function main() {
  if (!flag("--update-golden")) await writeFixtures();
  await writeGoldens();
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
