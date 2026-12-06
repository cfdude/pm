// scripts/lib/tool-currency.mjs
// "Which OpenSpec is installed, and does pm support it?" — the CLI `pm` sits above that does NOT update itself. Depends on lib/constants.mjs
// and lib/invocation.mjs; nothing here calls back into the engine.
//
// WHAT THIS FILE ONCE DID, AND WHY IT NO LONGER DOES (openspec-2-compat 3.3, design D3). It compared the OpenSpec version STAMPED into the
// project's generated skill files (`generatedBy`) with the installed CLI and told the user to run `openspec update` (gh#128). On OpenSpec 2.x
// that comparison measures nothing pm may act on: the skills live under `.agents/skills/` and `.claude/skills/` holds symlinks, the stamp's
// location moved, and pm no longer reads, scans or tests git-tracking of any OpenSpec-generated file. So the drift check, its HOLD text and
// its tracked-ness probe are gone, and so is the question "is this project current with the CLI".
//
// WHAT REPLACES IT is one fact pm can state without reading a generated file: `openspecSupportLine()` says so when the INSTALLED major is below 2,
// because pm 0.58 and later support OpenSpec 2.x only. Absent, unreadable and 2-or-higher are all SILENT: "cannot tell" is never a claim.
//
// ARCHITECTURAL LAW, restated because this is the one file in the engine that could break it: `pm` is an INSTRUCTION layer, never an
// INTEGRATION layer. Reading a local version is a READ, the same class as git.mjs's `merge-base`, which contacts nothing. Running `openspec
// update` is a MUTATION, and the engine must never perform it. The ONLY argvs this file ever pass to the `openspec` binary are `--version`
// and the read-only `validate <id> --strict`, and a source scan in scripts/test/functional/tool-currency.test.mjs fails the suite if any lib file
// ever passes another.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { engineRoot, escapeControls } from "./constants.mjs";
import { currentEnv } from "./invocation.mjs";

const SEMVER = /(\d+\.\d+\.\d+)/;

/** Is there an `openspec/` DIRECTORY at `root`? THE one existence predicate of OpenSpec-related checks (the support line here, the addenda in
 *  openspec-addenda.mjs): a directory, not any entry of that name. The root is read PER CALL, never at module load (the defect 3.2 fixed for the
 *  twelve constants in constants.mjs: a frozen path checks another tree's `openspec/` in an in-process invocation). */
export function hasOpenspecDir(root = engineRoot()) {
  try { return fs.statSync(path.join(root, "openspec")).isDirectory(); } catch { return false; }
}

/** The OpenSpec CLI version installed on this machine — or `null`, meaning CANNOT TELL.
 *
 *  `null` is a THIRD answer and not a disguised "current", exactly as git.mjs's `isAncestor`
 *  returns `null` rather than `false`: no CLI on PATH, a binary that fails, or output carrying
 *  no version. Every caller treats it as "this check does not apply", because a nudge derived
 *  from a comparison that never happened would be asserting drift it did not measure.
 *
 *  `PM_OPENSPEC_VERSION` is the test seam, env-first in the same shape `PM_CACHE_ROOT` is for
 *  `newestInstalledVersion()`. Set-but-empty deliberately forces the cannot-tell branch, so a
 *  suite can pin that branch on a machine that DOES have the CLI installed.
 *
 *  execFileSync with an argv array, never a shell string, and never any argv but `--version` —
 *  see this file's header. The timeout matters: this runs on the SessionStart hook, and a child
 *  that hangs there hangs every session start. */
export function installedOpenspecVersion() {
  const r = installedOpenspec();
  return r.version === undefined ? null : r.version;
}

/** The OpenSpec package's published name — the package.json a resolved `openspec` binary sits in. */
const OPENSPEC_PACKAGE = "@fission-ai/openspec";
/** How long the spawn FALLBACK waits. Was 3000, which a loaded machine exceeded (60 concurrent
 *  `--version` spawns peaked at 3973 ms, 51 of 60 over 3 s — gh#196). The file read below is the
 *  primary path and never waits; this only bounds the rare case it cannot answer. */
const SPAWN_TIMEOUT_MS = 15000;
const spawnTimeoutMs = () => {
  const n = Number(currentEnv().PM_OPENSPEC_SPAWN_TIMEOUT_MS);   // test seam, same family as PM_OPENSPEC_VERSION
  return Number.isFinite(n) && n > 0 ? n : SPAWN_TIMEOUT_MS;
};
// Per process, keyed by the binary it was asked of: every render re-asks, and an answer that can land on
// either side of a timeout is exactly what made the drift line flap (gh#196).
const spawnAnswers = new Map();

/** The environment EVERY engine spawn of `openspec` runs with: the caller's, with OpenSpec's telemetry and update check switched off.
 *  `validate` runs OpenSpec's preAction hook, which POSTs usage telemetry unless `OPENSPEC_TELEMETRY=0` or `DO_NOT_TRACK=1` is set. pm is an
 *  instruction layer and opens no network connection, so it sets all three, overriding whatever the user's shell says. Measured on 2.1.0
 *  (verification-2x.txt item 8): `OPENSPEC_NO_UPDATE_CHECK=1` ALONE still calls the telemetry endpoint; either of the other two stops it.
 *  A copy: the input object is never modified. Applied at both spawn sites (validate and `--version`). */
export function openspecSpawnEnv(env) {
  return { ...env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1", OPENSPEC_NO_UPDATE_CHECK: "1" };
}

/** Does `openspec validate <id> --strict` pass? `{state:"pass"}`, `{state:"fail", output}` (validate ANSWERED with a
 *  non-zero exit status) or `{state:"unknown"}` (no CLI, a timeout, a signal: could not tell, never a failure).
 *  The SECOND and last argv the engine passes to `openspec` (gh#243): a local, read-only check of files on disk,
 *  asked here because this is the one module the spawn allowlist lets run `openspec`. The caller guarantees `id`
 *  is a safe argv word (openspec-validate.mjs). Unpiped, and the EXIT STATUS decides, never the last output line. */
export function runOpenspecValidate(id) {
  try {
    execFileSync("openspec", ["validate", id, "--strict"], {
      cwd: engineRoot(), encoding: "utf8", timeout: spawnTimeoutMs(), stdio: ["ignore", "pipe", "pipe"],
      env: openspecSpawnEnv(currentEnv()),
    });
    return { state: "pass" };
  } catch (e) {
    if (e && typeof e.status === "number" && e.status !== 0) {
      return { state: "fail", output: [e.stdout, e.stderr].filter(Boolean).join("\n") };
    }
    return { state: "unknown" };
  }
}

/** The first executable named `openspec` on `PATH`, or `null`. A READ — no spawn. */
function openspecOnPath() {
  for (const dir of String(currentEnv().PATH || "").split(path.delimiter)) {
    if (!dir) continue;
    const candidate = path.join(dir, "openspec");
    try { fs.accessSync(candidate, fs.constants.X_OK); if (fs.statSync(candidate).isFile()) return candidate; }
    catch { /* not here */ }
  }
  return null;
}

/** The version from the package.json beside the resolved binary: follow the symlink, then walk up to the
 *  `@fission-ai/openspec` package. `null` where the layout is not that (a wrapper script, a shim). */
function versionFromPackage(binary) {
  let dir;
  try { dir = path.dirname(fs.realpathSync(binary)); } catch { return null; }
  for (let i = 0; i < 5; i++, dir = path.dirname(dir)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
      if (pkg && pkg.name === OPENSPEC_PACKAGE) {
        const m = String(pkg.version).match(SEMVER);
        return m ? m[1] : null;
      }
    } catch { /* keep walking */ }
    if (path.dirname(dir) === dir) break;
  }
  return null;
}

/** The three-way answer behind `installedOpenspecVersion()` and `openspecSupportLine()`:
 *    `{ version }`  — read.
 *    `{ absent }`   — no `openspec` on PATH: nothing to compare against, and silence is right.
 *    `{ unknown }`  — the CLI IS on PATH and its version could not be read (a slow or failing
 *                     `--version`). NOT "current" and NOT "absent". openspecSupportLine() treats it as silence:
 *                     a reading that could not be taken is never reported as a verdict (it was a line of its own
 *                     under the retired drift check, gh#196).
 *  `PM_OPENSPEC_VERSION=unknown` forces the unknown branch (test seam). */
export function installedOpenspec() {
  const override = currentEnv().PM_OPENSPEC_VERSION;
  if (override !== undefined) {
    if (String(override).trim().toLowerCase() === "unknown") return { unknown: true };
    const m = String(override).match(SEMVER);
    return m ? { version: m[1] } : { absent: true };
  }
  const binary = openspecOnPath();
  if (binary === null) return { absent: true };
  const fromFile = versionFromPackage(binary);
  if (fromFile !== null) return { version: fromFile };
  if (!spawnAnswers.has(binary)) {
    let answer;
    try {
      const out = execFileSync("openspec", ["--version"], {
        cwd: engineRoot(), encoding: "utf8", timeout: spawnTimeoutMs(), stdio: ["ignore", "pipe", "ignore"],
        env: openspecSpawnEnv(currentEnv()),
      });
      const m = String(out).match(SEMVER);
      answer = m ? { version: m[1] } : { unknown: true };
    } catch { answer = { unknown: true }; }
    spawnAnswers.set(binary, answer);
  }
  return spawnAnswers.get(binary);
}

/** The one support line, or `null`. `openspec/` absent: `null`, and NOTHING is asked of the CLI (the guard is FIRST, so a repo without OpenSpec
 *  never spawns a process on the SessionStart hook; briefing.mjs and migrations.mjs call this and nothing before it). The installed major below 2:
 *  the line, naming the installed version. Major 2 or higher, no CLI on PATH, a CLI whose version could not be read, or a version that does not
 *  parse: `null`. A reading that could not be taken is never reported as a verdict about the install.
 *
 *  `exists` and `installed` are the seams the unit test drives; production passes neither. */
export function openspecSupportLine({ exists = hasOpenspecDir, installed = installedOpenspec } = {}) {
  if (!exists()) return null;
  const found = installed();
  const m = found && typeof found.version === "string" ? /^(\d+)\.\d+\.\d+/.exec(found.version) : null;
  if (!m || Number(m[1]) >= 2) return null;
  return escapeControls(`⚠ OpenSpec ${found.version} is installed, and pm 0.58 and later support OpenSpec 2.x only. ` +
    "Upgrade the OpenSpec CLI to 2.x; pm's engine never runs it for you (pm instructs, it does not integrate).");
}
