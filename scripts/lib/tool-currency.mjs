// scripts/lib/tool-currency.mjs
// "Is the tool current, and is THIS PROJECT current with it?" — for the CLIs `pm` sits above
// that do NOT update themselves. Depends on lib/constants.mjs, lib/plugin-meta.mjs (cmpVer) and
// lib/epic-progress.mjs (activeChangeIds); nothing calls back into this file.
//
// WHY THIS EXISTS (gh#128). `pm` and `superpowers` are PLUGINS: they auto-update, and pm already
// nudges when a repo's stamped `pmVersion` lags the installed plugin. `openspec` is a CLI the
// user upgrades by hand, and `openspec update` — which regenerates the per-project instruction
// files, slash commands and skills the whole OpenSpec lane runs on — is a SEPARATE, manual,
// per-project step. So a machine can carry OpenSpec 1.10.0 while a project still runs 1.6.0's
// generated artifacts, indefinitely, with nothing anywhere saying so. Measured in pm's own
// repository: four minor versions stale, while actively running an OpenSpec change, with two
// upstream skills (`openspec-sync-specs`, `openspec-update-change`) that this project's agents could not
// know existed.
//
// ARCHITECTURAL LAW, restated because this is the one file in the engine that could break it:
// `pm` is an INSTRUCTION layer, never an INTEGRATION layer. Reading a local version is a READ —
// the same class as git.mjs's `merge-base`, which contacts nothing. Running `openspec update`
// is a MUTATION, and the engine must never perform it: it emits the instruction and whoever reads
// the instruction — agent or human — runs the command. That is a statement about pm's ENGINE, not
// a permission boundary: an agent reading the nudge MAY run `openspec update` immediately, and the
// safety requirement is reviewing the diff, not who typed it. The ONLY argvs this file ever
// pass to the `openspec` binary are `--version` and the read-only `validate <id> --strict`, and a source scan in
// scripts/test/tool-currency.test.mjs fails the suite if any lib file ever passes another.
//
// THE GENERAL FORM. Every CLI in the stack has this failure mode; OpenSpec is simply the one
// pm's own workflow depends on most. The module is deliberately named for the QUESTION rather
// than for OpenSpec, and the shape a second CLI would reuse is: (1) an env-overridable reader
// for the installed version, (2) a reader for the version that generated THIS project's
// artifacts, (3) a `null`-means-cannot-tell comparison, (4) one shared line emitter that every
// surface calls so two surfaces can never disagree. It is NOT generalized into a registry
// today, because there is exactly one caller and a registry with one entry is a guess about the
// second.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { engineRoot, escapeControls } from "./constants.mjs";
import { cmpVer } from "./plugin-meta.mjs";
import { activeChangeIds } from "./epic-progress.mjs";
import { currentEnv, gitOps } from "./invocation.mjs";

const SEMVER = /(\d+\.\d+\.\d+)/;
// PER CALL, NOT AT MODULE LOAD — the same defect 3.2 fixed for the twelve constants in
// constants.mjs, in a module that sweep never looked at. Frozen here, both paths came from
// whichever root was current when this module was FIRST imported, so an in-process invocation
// checked ANOTHER tree for `openspec/` and for the installed skills.
const openspecDir = () => path.join(engineRoot(), "openspec");
const skillsDir = () => path.join(engineRoot(), ".claude", "skills");

/** The paths `openspec update` regenerates for the `claude` host tool, repo-relative and in the
 *  form the user is told to look at. Named once so the nudge text and the tracked-ness probe
 *  cannot drift apart. */
export const OPENSPEC_GENERATED_PATHS = [".claude/skills/openspec-*", ".claude/commands/opsx/"];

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

/** The environment `openspec validate` is spawned with: the caller's, with OpenSpec's telemetry switched off.
 *  `validate` runs OpenSpec's preAction hook, which POSTs usage telemetry unless `OPENSPEC_TELEMETRY=0` or
 *  `DO_NOT_TRACK=1` (or `CI`) is set. pm is an instruction layer and opens no network connection, so it sets
 *  both, overriding whatever the user's shell says. (The old `--version` probe never ran that hook.) */
export function validateSpawnEnv(env) {
  return { ...env, OPENSPEC_TELEMETRY: "0", DO_NOT_TRACK: "1" };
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
      env: validateSpawnEnv(currentEnv()),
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

/** The three-way answer behind `installedOpenspecVersion()`:
 *    `{ version }`  — read.
 *    `{ absent }`   — no `openspec` on PATH: nothing to compare against, and silence is right.
 *    `{ unknown }`  — the CLI IS on PATH and its version could not be read (a slow or failing
 *                     `--version`). NOT "current" and NOT "absent": it is reported as unknown (gh#196), because
 *                     reporting nothing made the drift line appear and disappear between renders of a
 *                     committed file.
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
        env: currentEnv(),
      });
      const m = String(out).match(SEMVER);
      answer = m ? { version: m[1] } : { unknown: true };
    } catch { answer = { unknown: true }; }
    spawnAnswers.set(binary, answer);
  }
  return spawnAnswers.get(binary);
}

/** The `generatedBy` stamp in a generated file's YAML frontmatter, or null.
 *
 *  Confirmed against real artifacts rather than guessed at: `openspec update` records the
 *  generating version as `generatedBy: "1.10.0"` inside the `metadata:` block of the frontmatter
 *  of each `SKILL.md` under a `.claude/skills/openspec-…` directory. It is NOT in
 *  `openspec/config.yaml` (which
 *  carries only `schema:` and optional project context) and NOT in `.claude/commands/opsx/*.md`.
 *
 *  Scoped to the frontmatter block on purpose — matching the whole file would let prose in a
 *  skill body about this very mechanism report itself as a version stamp. */
function generatedByOf(file) {
  let txt;
  try { txt = fs.readFileSync(file, "utf8"); } catch { return null; }
  if (!txt.startsWith("---")) return null;
  const end = txt.indexOf("\n---", 3);
  if (end < 0) return null;
  const m = txt.slice(0, end).match(/^\s*generatedBy:\s*["']?(\d+\.\d+\.\d+)["']?\s*$/m);
  return m ? m[1] : null;
}

/** The OpenSpec version that generated THIS project's artifacts — or `null`, cannot tell.
 *
 *  THE OLDEST STAMP GOVERNS when the generated files disagree. A partial update (interrupted,
 *  or a file restored from an older commit) leaves a mix, and the agent reads all of them: the
 *  oldest artifact is what actually constrains its behavior, so reporting the newest would
 *  understate the drift and could report "current" while the agent is following 1.6.0 text.
 *
 *  `null` where no stamp is discoverable: artifacts generated for a host tool other than
 *  `claude` land elsewhere and are not read here, and artifacts predating the stamp carry none.
 *  Both are cannot-tell, never stale — which is what makes this safe by construction on a repo
 *  this reader does not understand. */
export function projectOpenspecVersion() {
  let dirs;
  try { dirs = fs.readdirSync(skillsDir(), { withFileTypes: true }); } catch { return null; }
  let oldest = null;
  for (const d of dirs) {
    if (!d.isDirectory() || !d.name.startsWith("openspec-")) continue;
    const v = generatedByOf(path.join(skillsDir(), d.name, "SKILL.md"));
    if (v && (oldest === null || cmpVer(v, oldest) < 0)) oldest = v;
  }
  return oldest;
}

/** Are the generated artifacts git-TRACKED here?  true | false | null (cannot tell).
 *
 *  This decides whether "review the diff" is real advice or vacuous. `openspec update` rewrites
 *  those files IN PLACE — 12 of them in the repo that raised gh#128 — so where they are tracked,
 *  `git diff` afterwards is exactly the review the user needs. Where they are NOT tracked (or
 *  are git-ignored), `git diff` shows NOTHING, and any local edit to `.claude/skills/openspec-*`
 *  is destroyed with no trace. Telling that user to "review the diff" would be advice that
 *  cannot be followed, so the nudge tells them to copy the files aside first instead.
 *
 *  `null` is treated as the untracked case by the emitter, deliberately: not being able to
 *  confirm a diff will exist is not grounds to promise one.
 *
 *  THE PATHSPEC AND THE OUTPUT ARE BOTH cwd-RELATIVE, AND THAT IS THE POINT. `git ls-files`
 *  walks UP to find a repository, so a pm-managed project nested inside a larger repo queries
 *  the enclosing repo's index. Measured, not assumed: with a cwd-relative pathspec the match is
 *  confined to files under ROOT and the printed paths are relative to ROOT, so an enclosing
 *  repo's own `.claude/skills/openspec-…` can never be mistaken for this project's. Do NOT
 *  "harden" this with `--full-name` or by resolving against `rev-parse --show-toplevel`: that
 *  breaks both nested cases at once — reporting a nested-but-tracked project as untracked, and,
 *  worse, an ignored project as tracked, which promises a diff the run will not produce.
 *  scripts/test/tool-currency.test.mjs pins both directions.
 *
 *  Local git plumbing only — `ls-files` reads the index and contacts nothing. */
export function generatedArtifactsTracked() {
  try {
    // THROUGH THE GATEWAY, while this module's OTHER exec site — the `openspec --version` probe
    // above — deliberately is not: the gateway is over GIT, and that call is the only non-git spawn
    // in the engine. It is listed here rather than left implicit so the call-site sweep's omission
    // is a named decision and not a miss (required task item 1).
    const out = gitOps().lsFiles([".claude/skills", ".claude/commands/opsx"]);
    return out.split("\n").some(l => /^\.claude\/(skills\/openspec-|commands\/opsx\/)/.test(l.trim()));
  } catch { return null; }
}

/** The drift finding, or `null` when there is nothing to say.
 *
 *  THE ORDER OF THE GUARDS IS LOAD-BEARING. Every cheap local `fs` read runs BEFORE the spawn,
 *  so a repo with no `openspec/` and no generated stamp — which is most repos, and every
 *  fixture in most of this suite — never pays for a child process on the SessionStart hook.
 *
 *  `project >= installed` is silence, not just equality: a project stamped NEWER than the
 *  reading is a stale reading or a downgraded CLI, and `openspec update` would move the project
 *  BACKWARDS. There is no instruction to give. */
export function openspecCurrency() {
  if (!fs.existsSync(openspecDir())) return null;      // not initialized — a different message
  const project = projectOpenspecVersion();
  if (project === null) return null;                  // cannot tell
  const found = installedOpenspec();
  if (found.absent) return null;                      // no CLI at all — nothing to compare against
  // PRESENT BUT UNREADABLE is a finding, not silence (gh#196): "cannot tell" and "current" must not render alike
  // when the CLI exists, or the line flaps in and out of a committed PROJECT.md with the machine's load.
  if (found.unknown) return { project, unknown: true };
  const installed = found.version;
  if (cmpVer(project, installed) >= 0) return null;   // current, or ahead
  return { project, installed, changes: activeChangeIds(), tracked: generatedArtifactsTracked() };
}

/** The nudge, as lines — THE single emitter every surface calls.
 *
 *  Shared rather than written twice, for the reason `gateSummary` is shared: two surfaces that
 *  compose the same finding independently eventually disagree about it, and a finding that
 *  reads one way in the brief and another at `/pm:upgrade` is worse than no finding.
 *
 *  DECISION — DO NOT SUPPRESS MID-CHANGE, DOWNGRADE. `openspec update` rewrites the instruction
 *  files an in-flight change is being authored against, so telling the user to run it now is
 *  wrong. Full suppression is ALSO wrong, and wrong in the direction that costs everything:
 *  the repository that raised this issue nearly always has a change open, so a nudge suppressed
 *  by an active change is a nudge that never fires — which is precisely how four minor versions
 *  of drift accumulated unseen. So the drift is always reported; only the imperative changes,
 *  becoming "review before running it" (softened by gh#262: pm's own clause no longer lives in those files). */
export function openspecCurrencyLines() {
  const c = openspecCurrency();
  if (!c) return [];
  if (c.unknown) {
    // One fixed line: no timing, no load figure, nothing that differs between two renders of the same state.
    const U = [];
    U.push(`⚠ OpenSpec drift UNKNOWN — this project's generated instruction files are ${c.project}, but the ` +
      "installed CLI is on PATH and its version could not be read. Run `openspec --version` yourself and compare; " +
      "if it is newer, `openspec update` (pm's engine never runs it for you).");
    return U.map(escapeControls);
  }
  const L = [];
  L.push(`⚠ OpenSpec drift — this project's generated instruction files are ${c.project}, ` +
    `the installed CLI is ${c.installed}. Run \`openspec update\` yourself; pm's engine never runs it ` +
    "for you (pm instructs, it does not integrate).");
  L.push(`   It rewrites ${OPENSPEC_GENERATED_PATHS.join(" and ")} in place, and local edits there ` +
    "are overwritten silently — never accept it blind.");
  if (c.tracked === true) {
    L.push("   Those files are git-tracked here, so `git diff` after the run IS the review — read it before committing.");
  } else if (c.tracked === false) {
    L.push("   Those files are NOT git-tracked here, so the run leaves no diff to review — run " +
      "`openspec update --dry-run` first to see what it would rewrite.");
  } else {
    L.push("   Could not tell whether those files are git-tracked here — run `openspec update --dry-run` " +
      "first, or the run may leave nothing to compare against.");
  }
  if (c.changes.length) {
    L.push(`   ⏸ HOLD — ${c.changes.map(id => `\`${id}\``).join(", ")} ` +
      `${c.changes.length === 1 ? "is" : "are"} in flight: review before running \`openspec update\`, which rewrites the very ` +
      "instruction files that change is being authored against. Update on a branch and read the diff, or archive the change first.");
  }
  // Escaped HERE, not only at a caller's line sink: `upgrade` writes these lines straight to stderr, and
  // the versions and change ids come from the workspace (user-text-never-forges-output, Gate 2 T-S2).
  return L.map(escapeControls);
}
