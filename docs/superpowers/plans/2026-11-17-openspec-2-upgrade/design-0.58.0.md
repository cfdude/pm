# Design: pm 0.58.0, epic `openspec-2-compat`

Date: 2026-11-22. Status: DRAFT for Gate 1 prep. Nothing here is built. Inputs: `plan.md` in this
folder (revisions, Phase 0 trial, decisions), the fixtures prototype in the session scratchpad
(`fixtures-proto/build.sh`, `results.psv`), and the engine on `dev` @ 34cfd2a4 (plugin 0.56.0).
Every `file:line` below was read from disk on 2026-11-22. Paths are under `~/Documents/Repos/pm/`.

No 1.x compatibility (Rob, revision 2). pm 0.58.0 targets OpenSpec 2.x only and says so.
Work happens on branch `openspec-2.x`, cut from `dev` after the fleet is upgraded; the OpenSpec change
directory is created there, not now.

## 0. Shape of the change

The epic bundles three things that share one property: each must exist BEFORE 0.59.0 (rename to `.pm/`)
and 0.60.0 (global install) can be tested. Recommendation: one OpenSpec change, **three capability
specs**, so Gate 1 has crisp WHEN/THEN per capability and the release-scope cross-spec review
(required task item 5, since the release holds 2+ spec files) has something to compare.

| Capability | Purpose | Touches behaviour? |
|---|---|---|
| `openspec-2-support` | emitters, addenda, drift check and spawn env speak OpenSpec 2.x | yes |
| `pm-paths-resolver` | one module owns every `.conductor/` path | NO (pure refactor, byte-identical output) |
| `history-fixtures` | frozen version-field reader + fixtures-from-history harness | no (test infra + one extracted reader) |

Build order inside the change (rationale in 2.4 and 4): harness first, resolver second, OpenSpec 2.x
third. The harness captures goldens from the CURRENT engine, so it is the safety net the refactor needs.

Verified this session, beyond the Phase 0 table (trial home: scratchpad `os2-trial/home2/`):
- 2.1.0 default install holds only SIX skills: `openspec-apply-change`, `-archive-change`, `-explore`,
  `-propose`, `-sync-specs`, `-update-change`. No `onboard`, `verify`, `bulk-archive`, `new`, `continue`,
  `ff` (they are not in the default profile; a custom profile may add them: UNVERIFIED).
- The 2.1.0 archive skill's steps: 1 select, 2 artifact status, 3 task status, 4 assess/sync/verify sync,
  5 perform the archive, 6 display summary. pm's clause names "step 6" (`openspec-addenda.mjs:50-60`
  region, text at line 57); in 2.1.0 step 6 is only the summary. The "does each capability match"
  comparison, which the clause amends, is in step 4. The clause anchor is wrong on 2.x.
- `fs.Dirent.isDirectory()` is false for a symlink (checked with Node in the scratchpad). Under
  `--scope project`, `.claude/skills/openspec-*` are symlinks, so two engine scans skip them (section 1).

## 1. OpenSpec 2.x call-site changes

Derived with `rg`, not remembered. The engine spawns `openspec` at exactly two sites; everything else
is emitted text and file reads.

### 1.1 Command-name emitters (`/opsx:*` no longer exists)

Engine emitters (22 lines, 17 files): `scripts/lib/rules.mjs:369` (mirrored into every repo's CLAUDE.md),
`briefing.mjs:283`, `subcommands.mjs:604,715`, `openspec-addenda.mjs:44-46`, and comments in nine more
files (`rg -n "/opsx:" scripts/lib`). Shipped prose: about 31 mentions (README 7, `commands/` status 6,
epic 6, upgrade 3, sync 2, cross-spec-review 1, `skills/` 6, `agents/reconciler.md:23`). Tests: 35 lines
in 16 files.

DECISION 1.1: with no 1.x branch there is no resolver and no version detection. One module
`scripts/lib/openspec-ops.mjs`: a frozen map `operation -> { skill, invoke }` (e.g.
`archive -> { skill: "openspec-archive-change", invoke: "/openspec-archive-change" }`), with the invoke
form being what Rob's trial recorded ("skills are invoked as `/openspec-propose`"). Engine emitters
interpolate `opsName("archive")`. The plan's "single resolver mapping per detected major" is
**dropped**: it existed to serve two majors, and carrying a branch for a major pm does not support is
dead code with a test burden. Recommend: do not build version branching.
Comments that merely say "when `/opsx:archive` moves the directory" are reworded to "when the change
is archived" (no op name needed).
Prose in `commands/`, `skills/`, `agents/`, README is hand-edited to name the operation and the skill
("archive the change with the `openspec-archive-change` skill"). A new sweep pins zero `/opsx:`
occurrences in shipped surfaces (allowlist: `CHANGELOG.md`, `docs/`, historical text).

Risk: `/openspec-archive-change` as a slash form is a Claude Code skill-invocation fact that Phase 0
recorded but nothing in pm verifies. Open question Q1: emit the slash form or "the `openspec-…` skill"?
Recommendation: emit the skill NAME in prose and the slash form only inside the ops map, so a
Claude Code change to invocation syntax is a one-line fix.

### 1.2 Drift check, which goes silently blind

`tool-currency.mjs:54` `OPENSPEC_GENERATED_PATHS = [".claude/skills/openspec-*", ".claude/commands/opsx/"]`.
`:190` `generatedByOf` reads `metadata.generatedBy` from frontmatter; `:211` `projectOpenspecVersion`
scans `.claude/skills/openspec-*/SKILL.md` and `:216` filters with `d.isDirectory()`.
`:246-253` `generatedArtifactsTracked` greps `git ls-files` for those two paths. `:266` `openspecCurrency`
returns `null` when `project === null`.
Verified outcomes on 2.1.0 (Phase 0): default scope leaves NO project skills, so `project === null` and
the check is silent forever; `--scope project` leaves symlinks (skipped by `:216`) that also carry no
`generatedBy`. In every 2.x configuration the drift line can never fire again. That is not a bug to
patch; the thing it measured (project files lagging the CLI) does not exist in global scope.

DECISION 1.2 (recommendation): retire the project-stamp drift check. Delete `generatedByOf`,
`projectOpenspecVersion`, `generatedArtifactsTracked`, `OPENSPEC_GENERATED_PATHS`, the HOLD/diff text in
`openspecCurrencyLines`, and the `/pm:upgrade` step 4 prose (`commands/upgrade.md:78-109`). Replace with
ONE small finding, `openspecSupportLine()`:
- installed major < 2 (from the existing `installedOpenspec()` at `:154`): one line, "pm 0.58+ supports
  OpenSpec 2.x only; this machine has X.Y.Z. Install 2.x (Node 22.20.0+ for the npm install)."
- major >= 2, absent, or unknown: silent (absent and unknown stay "cannot tell", never a claim).
Rejected: reading the global lockfile `~/.agents/.skill-lock.json` `ref`. It reaches outside the project
into an OpenSpec-internal format (UNVERIFIED stable), against Rob's distance principle, and under 2.x
"drift" is a machine property, not a project one.
Consequence to state in the README and Changelog: pm no longer nudges `openspec update`.
Q2: keep an `openspec update --dry-run` hint in `/pm:upgrade`? Recommend no.

### 1.3 Addenda (`openspec-addenda.mjs`)

Three separate defects on 2.x:
1. `readGeneratedFiles` (`:115`) uses `listFiles(..., d.isDirectory())` at `:118`: symlinked skill dirs
   are skipped under project scope; global scope leaves nothing to read. The RESIDUAL detector (needle
   `archive-sync-kept-allowance`, `:25`) can only ever report on 1.x leftovers.
2. `currentOpenspecAddendaSection` (`:141`) derives the guardrail flags from `.claude/skills/<name>`
   existing (`:145`). In global scope (the default) all three flags are false, so the `onboard`,
   `verify` and `bulkArchive` guardrail bullets silently stop being emitted. The "present" probe has no
   2.x-valid meaning.
3. The archive clause cites "step 6" (text at `:57`), wrong on 2.1.0 (section 0).

DECISION 1.3 (recommendation):
- Emit the guardrail bullets UNCONDITIONALLY when `openspec/` exists. They are "never do X" guidance;
  harmless when the skill is absent, and the default 2.1.0 install lacks all three anyway, so the honest
  wording is conditional ("if the `openspec-onboard` skill is installed, never run it"). Reword each to
  skill names; recompute the byte caps (`OPENSPEC_ADDENDA_MAX_BYTES_FULL` 1200 at `:36`, per-bullet 260).
- Re-anchor the clause: "in the archive skill's post-sync comparison, a spec the sync deliberately kept
  and reported also counts as a match". No step number.
- Delete the RESIDUAL detector and the registry (`PM_OPENSPEC_ADDENDA`, `:25`). Its own header says
  retire after two releases of zero findings; with no 1.x support the files it scans are not the files
  OpenSpec writes. Keep MISSING (managed block lacks the section), which reads only the block.
- Rewrite line 56 ("`openspec update` rewrites `.claude/skills/openspec-*` and `.claude/commands/opsx/*`")
  to the 2.x fact: "`openspec update` replaces built-in `openspec-*` skill folders wholesale; pm never
  edits them; keep any pm clause here".
Interaction with 0.60.0: the addenda move to the global rules file there. 0.58.0 keeps them in the
managed block, so 0.60.0 inherits a correct, smaller text.
### 1.4 `changeRoot` and layout (Phase 0 resolved most of it)

Verified: `status --json` keys, `changeRoot`/`planningHome`/`artifactPaths`, the `openspec/` tree and the
archive layout are unchanged on 2.1.0. So `constants.mjs:73-74` and the parsers
(`spec-sync.mjs:85-160`, `epic-progress.mjs:307-330`) stay. The engine never reads `changeRoot` (only
prose does: `agents/reconciler.md:20-21`, `rules.mjs:348`), so no JSON probe is added (it would break the
two-spawn-site allowlist). The 2.1.0 archive skill shows `changeRoot` can differ from `openspec/changes`
under `--store <id>`; pm ignores stores (plan break 7) and the README says so. RISK: a change WITH tasks,
specs and deltas, and the 2.0.0 multi-line task fix against `epic-progress.mjs:307-330`, were never run;
a task runs both on a real 2.1.0 change before the parsers are declared unchanged.

### 1.5 Node floor

`runtime-support.mjs:26` `NODE_FLOOR_MAJOR = 22`; OpenSpec 2.x npm install needs 22.20.0+. The README
install line must say so (it currently shows `npm install -g @fission-ai/openspec`, README.md:150-155).

## 2. Path-resolver module

### 2.1 What the 158 hits actually are

`rg "\.conductor" scripts/lib scripts/conductor.mjs`: 158 lines in 35 files (the plan's "150 in 34 plus
8 in conductor.mjs" is the same set). Excluding pure comments, about 90 lines. They fall into five kinds,
and only the first two matter to a path change:

| Kind | Approx sites | Examples |
|---|---|---|
| A. filesystem path built from the literal | 9 | `constants.mjs:37` (`conductorDir`), `spend-tree.mjs:25`, `commit-watch.mjs:56`, `purge-logs.mjs:37`, `activity-log.mjs:48`, `subcommands.mjs:1902` (worktree discriminator), `store.mjs` `pathOf` inline names |
| B. repo-relative string used as a git pathspec, ignore line or regex | ~14 | `subcommands.mjs:48-70` `ENGINE_IGNORED`, `:331` `CONDUCTOR_OWN_FILES`, `created-at.mjs:36` `STATE_PATHSPEC`, `migrations.mjs:318`, `gate-guard.mjs:117` `RECORD_PATH` regex, `store.mjs:162` `STATE_DISPLAY_PATH` |
| C. message text naming the path | ~45 | refusals and warnings: `worktree-hygiene`, `save-report`, `refusal`, `update-epic`, `briefing:245`, `render:78`, `spend-tracking`, `dev-log`, `activity-report`, `overhead` |
| D. `verb-effects.mjs` "writes:" descriptions | 26 | `verb-effects.mjs:90-174` |
| E. rules text emitted into every repo's CLAUDE.md | 10 | `rules.mjs:579,653,811,817,824,847,903,1009,1055` |

The seam already exists and is the reason this is cheap: `constants.mjs:37-42` holds the root-relative
constants, `store.mjs:82` `ARTIFACT` is the logical-name table, and `diskStore.pathOf` (`store.mjs:~668`)
resolves each name through constants. The defects are the BYPASSES: names spelled inline in `pathOf`
(latch, honcho log, session claim) and the five kind-A sites above. `constants.mjs:20-36` already records
that an earlier sweep missed "five of which the engine WRITES" for exactly this reason.
Tests: 693 `.conductor` lines in 151 files under `scripts/test/` pin the on-disk layout. In 0.58.0 they
stay literal (no behaviour change; they ARE the contract). They are a 0.59.0 cost (section 2.4).

### 2.2 API sketch (`scripts/lib/pm-paths.mjs`)

Leaf module: imports `node:path` and the invocation root accessor only; no other lib file. Per-call
roots are mandatory (0.47.0; `constants.mjs` header): no module-level capture of a root or a layout.

```js
// the ONLY place the directory name is spelled
const LAYOUT = Object.freeze({ current: ".conductor", legacy: [] });   // 0.59.0: { ".pm", [".conductor"] }

export const recordDirName   = () => LAYOUT.current;
export const recordDir       = (root = engineRoot()) => path.join(root, LAYOUT.current);
export const recordFile      = (name, root = engineRoot()) => path.join(recordDir(root), name);
export const repoRel         = (name) => `${LAYOUT.current}/${name}`;        // pathspec, ignore line, message
export const recordPathRegex = () => /* built from LAYOUT.current (+ legacy) for gate-guard */;
export const readCandidates  = (name, root) => [recordFile(name, root), ...legacyFiles(name, root)];
export const hasRecordDir    = (root) => /* current, else legacy (0.59.0), else false */;
```

`constants.mjs` re-exports `conductorDir`, `statePath`, `briefPath`, `renderStampPath`, `detoursLog`,
`writeConflictsLog` as thin wrappers over the new functions, so the ~100 importers of those six names
need zero edits. `store.mjs` `pathOf` becomes `recordFile(name)` for every name except `PROJECT.md`
(root artifact, `ROOT_ARTIFACTS` at `store.mjs:~110`).
Rejected: a layout object threaded through `ctx` (35 files for a value that changes once per major move).

### 2.3 Migration order of the hit sites (each step green on its own)

1. Add `pm-paths.mjs` + a unit test pinning every function's output for `.conductor`; `constants.mjs`
   re-exports. Zero behaviour change.
2. Kind A bypasses (9): route to `recordFile` / `recordDir`. Each is a separate commit with a twin; the
   call-site sweep (gate item 1) is `rg -n 'path\.join\([^)]*"\.conductor"'` and must reach zero outside
   `pm-paths.mjs`.
3. Kind B (14): `repoRel(...)`. `ENGINE_IGNORED` becomes a function of the layout (still frozen per call).
   `gate-guard.mjs:117` regex built from `recordPathRegex()`; its adversarial tests (23 `.conductor`
   mentions in `commands/gate-guard.md`) must pass unchanged.
4. Kind C and D (~70): interpolate `repoRel("state.json")` etc. Output bytes identical; pinned by the
   existing tests that assert on message text.
5. Kind E (10): interpolate in `rules.mjs`. THE RENDERED RULES BLOCK MUST BE BYTE-IDENTICAL: the existing
   `rules-0.5x-*.txt` fixtures plus the history harness (section 4) prove it, and `upgrade` on a current
   repo must write no diff.
6. A sweep (`scripts/test/sweeps/`) that fails if any `scripts/lib/*.mjs` other than `pm-paths.mjs`
   contains `.conductor` outside a comment. Allowlist: the migration chain and fixtures (they name history).
Shipped prose (`commands/`, `skills/`, `agents/`, README: ~100 mentions) is static markdown and cannot
interpolate. It stays `.conductor/` in 0.58.0 (still true) and is rewritten in 0.59.0 with its own sweep.

### 2.4 How it serves `.pm/` later (0.59.0)

- Flip `LAYOUT` to `{ current: ".pm", legacy: [".conductor"] }`. Writes always go to `.pm/`; reads try
  `readCandidates`. One read-both rule: `.pm/` wins if present; if only `.conductor/` exists the engine
  migrates by `git mv` (auto-commit covering BOTH pathspecs, `.conductor/` and `.pm/`: a commit of `.pm/` alone leaves the old paths' deletions unstaged, cfdude/pm#288) rather than reading both forever. Recommend
  read-both for ONE release, then drop `legacy`.
- The history harness (section 4) is the proof: every historical fixture lives under `.conductor/`, so a
  rename that loses a file fails 71 fixtures at once. This is why the harness precedes the resolver.
- The frozen version reader (section 3) takes TEXT, not a path, so the rename does not touch it.
- `.pm/.local/` (machine-local files) becomes one more name class in `pm-paths.mjs`; deciding which
  current artifacts are "local" is 0.59.0 work, but 0.58.0 should tag them in the `ARTIFACT` table now
  (logs, brief, session claim, `spend/`, `commit-observe.json`, activity segments) as a `local: true`
  field with no effect yet. Cheap, makes the 0.59.0 diff mechanical (Q4; recommend now).

## 3. Frozen version-field reader

Today four sites read `state.pmVersion` AFTER `loadState()`: `migrations.mjs:234` (the migration gate),
`briefing.mjs:156`, `changelog.mjs:25`, `board.mjs:433`. `loadState` runs `shapeProblem`
(`store.mjs:220`) and can refuse a file; and the prototype showed 0.2.0 stamps NO `pmVersion` at all
(`results.psv` row 0.2.0: `none`), which `migrations.mjs:234` reads as `"0.0.0"` by an inline `||`.

CONTRACT (`scripts/lib/version-field.mjs`, zero imports, frozen):
1. Input is the TEXT of the state file. Output `{ kind: "ok", version } | { kind: "absent" } |
   { kind: "unreadable" }`. Never throws. Location is not its concern (the resolver finds the file;
   `.conductor/state.json` today, `.pm/state.json` in 0.59.0).
2. The field is the top-level key `pmVersion`. A string whose leading `^\d+\.\d+\.\d+` parses;
   anything after the patch is ignored.
3. `absent` (no key, not a string, no semver) is the legacy answer and callers treat it as `0.0.0`
   (the 0.2.0 fixture exists in the wild).
4. It does NOT call `loadState`, `shapeProblem`, `defaultState` or any engine module. It must work on a
   file the strict reader refuses; that is the entire point (an upgrade must be able to read the stamp of
   a repo whose shape the current engine would refuse).
5. It reads no other key. In particular not `version: 1` (the schema counter from `defaultState`,
   `store.mjs:243`).
6. The compare function is frozen beside it (the existing `cmpVer`, `plugin-meta.mjs:105`; moved and
   re-exported, behaviour unchanged: numeric, tolerant, three components).
WHAT MAY NEVER CHANGE: the key name, the top-level position, the semver prefix rule, absent meaning
0.0.0, the zero-import property, and "no migration entry is ever removed or reordered"
(`migrations.mjs:41-45` already says this in prose). A future format change adds a SECOND field with its
own reader; it never repurposes `pmVersion`.
Enforcement: (a) the 71-stamp table test (harness, section 4) asserts the reader's answer per fixture;
(b) a sweep asserts the module has no `import`/`require`; (c) mutation: have it throw on a bad file, or
read `version`, and prove a test fails.
Call-site completeness (gate item 1): the four sites above migrate to the reader; derive by
`rg -n "pmVersion" scripts/lib`. The writers (`plugin-meta.mjs:115` `stampVersion`) are NOT the reader
and stay. Inverse (item 1): "write the stamp" exists; "clear/reset the stamp" is not needed (a repo is
never downgraded), justify in the change.
## 4. Fixtures-from-history harness (permanent)

### 4.1 What the prototype proved

71 of 71 versions (0.2.0 to 0.56.0; 0.54.0 retired; versions derived from `plugin.json` history) built a
fixture with their own `init`, migrated to 0.56.0 with `upgrade`, and a second `upgrade` changed nothing
(`results.psv`). Weakness: init-only fixtures hold no epics, detours, releases or gates, so data-transforming
migrations are barely exercised (a 0.56.0 fixture `state.json` is 197 bytes).

### 4.2 Design: generate once, commit the fixtures, no old engines

The prototype's expensive half (extract 71 old engines with `git archive`, run old `init`) is a
GENERATION step. After it, the harness needs only the current engine. So:
- `scripts/test/fixtures/history/<version>/state.json` committed for all 71 (about 71 x under 1 KB).
- The rules block: `CLAUDE.md` is 1.5 KB at 0.2.0 and 30.8 KB at 0.56.0; the prototype's full fixture
  set is about 2 MB, nearly all rules text, which git history already holds. Commit `CLAUDE.md` only for
  versions where the managed-block marker line or structure differs (the block-rewrite path), content-
  addressed. Open question Q6: how many distinct block epochs? Unmeasured; task 1.2 measures it and the
  fallback is "all 71 CLAUDE.md files" (~2 MB), acceptable but wasteful.
- `scripts/test/fixtures/history/generate.mjs` (Node built-ins, git + spawn, run BY HAND, never in a
  default run). Adding a fixture for a new release becomes a step in `release-checklist`.
- Stronger fixtures (the plan's caveat): 0.58.0 ships init-only (all 71) plus about 15 hand-built rich
  fixtures, one per migration-bearing version. A scripted verb-sequence generator is a later epic (Q7).

### 4.3 Where it lives in the test rungs (CLAUDE.md "Tests" and `.claude/agent-startup.md`)

Following the global rule "a real thing is split in two: real test triggered, mocked twin default":

| Piece | Rung | Runs | Spawns/git? |
|---|---|---|---|
| Reader table test: 71 stamps through `readStampedVersion` | unit (value) | every commit | no |
| Migration twin: fixture `state.json` -> `applyMigrations(state)` -> assert reaches current `pmVersion`, passes `shapeProblem`, second apply is a no-op, equals golden | assert rung (reads fixture bytes) | every commit | no |
| Real run: per fixture a temp git repo (hermetic git, `fixtures/hermetic-git.mjs`), real `conductor.mjs upgrade` twice, compare tree to golden, second run diff-empty | functional (`scripts/test/functional/history-fixtures.test.mjs`) | CI + `certify functional`, triggered when `migrations.mjs`, `version-field.mjs`, `store.mjs` or `rules.mjs` change | yes |
| Sweep: reader module has no imports; no lib file builds `.conductor` outside `pm-paths.mjs` | sweeps (`scripts/test/sweeps/`) | `certify sweeps` | no |

The twin needs one small refactor: extract the loop at `migrations.mjs:237-241` into an exported
`applyMigrations(state, stamped)` returning `{ applied }`. `upgrade` calls it; behaviour identical.
The functional file and the assert twin share one id (the drift script refuses a functional id with no
twin, `agent-startup.md`).
GOLDENS: `scripts/test/fixtures/history/expected/<version>.state.json`, the migrated state at the
current release. They change when a release adds a migration; regeneration is an explicit
`generate.mjs --update-golden` run, and the diff IS the review of what each migration did to each
historical shape. Normalise `epics[].createdAt`-style timestamps and `revision` before compare.

Cost, measured on 2026-11-22 in the scratchpad: one `conductor.mjs upgrade` on a 0.40.0 and a 0.2.0
fixture took 145-153 ms wall. The real tier is about 71 x (copy + hermetic git init/commit + 2 upgrades)
which I estimate at 45-60 s total (estimate, not measured end to end; the existing functional half took
about 4.5 minutes on 2026-09-30, so this adds roughly 20%). The default-tier twin is 71 in-memory
migrations, milliseconds each; well inside the "default tier under a minute" rule. Peak memory: node
processes of the current engine, one at a time; no GPU/network. The global rule asks me to watch cost
every run: task 4.4 records `/usr/bin/time -l` for both tiers and fails the task if the default tier
adds more than 2 s.
Caveat from the prototype to close: no `verify-state` after migration and no older Node majors; the
functional file runs `verify-state` per fixture, and the CI matrix covers the supported majors.

## 5. Spawn-env fix (`tool-currency.mjs:168`)

`installedOpenspec()` falls back to `execFileSync("openspec", ["--version"], ...)` at `:168` with
`env: currentEnv()` (`:170`), the caller's raw environment. The validate spawn at `:104-106` uses
`validateSpawnEnv` (`:93`), which sets `OPENSPEC_TELEMETRY=0` and `DO_NOT_TRACK=1`. The plan's network
rule (verified, gh#243): every OpenSpec command POSTs telemetry; `update` and `version --check` also hit
the npm registry; the two telemetry vars stop all of it. The `--version` probe usually never spawns
(`versionFromPackage(binary)`, `:130`, reads `package.json` first) so the exposure is the fallback only,
but a probe that hits the network with a user's raw env contradicts the "instruction layer" law.
DECISION 5: rename `validateSpawnEnv` to `openspecSpawnEnv` and set THREE variables
(`OPENSPEC_TELEMETRY=0`, `DO_NOT_TRACK=1`, `OPENSPEC_NO_UPDATE_CHECK=1`); use it at both sites. Keep the
old export name as an alias for one release only if a test or doc imports it (`rg validateSpawnEnv`
shows only `scripts/test/assert/gate1-validate-guard.test.mjs`, so no alias: update that test).
Tests: (a) unit: the function sets all three over any input env, overriding the user's values;
(b) a sweep derived with `fixtures/spawn-derivation.mjs` asserts that every `execFileSync("openspec"`
call in `scripts/lib` passes `env: openspecSpawnEnv(`; (c) the existing "exactly two spawn sites" assert
(`scripts/test/assert/tool-currency.test.mjs:49-60`) stays. Mutation: drop one variable, and replace the
`:170` env with `currentEnv()`; each must fail a test. The plan's unverified npm-registry check inside `validate` does not matter here: the env var is set regardless.
Q8 (open): agent-run `openspec` commands are outside the engine; recommend no `OPENSPEC_TELEMETRY=0` prefix in guidance, but record the gap in the README.

## 6. README: 1.x is unsupported

Where: README.md:138-155 (the "OpenSpec" dependency bullet and the install block) and the "Tool
currency" paragraph at README.md:1921-1952, which is rewritten (section 1.2). Text (draft):
"pm 0.58 and later support **OpenSpec 2.x only**. OpenSpec 1.x is not supported: pm's emitted
instructions name the 2.x skills (`/openspec-propose`, `openspec-archive-change`, ...), which a 1.x
install does not have. Install with `npm install -g @fission-ai/openspec` (Node 22.20.0 or newer) or
the standalone executable. pm does not run `openspec update`, does not edit OpenSpec's files, and does
not support OpenSpec stores or a relocated `changes/` root."
Also: the Mintlify site `pm-plugin.dev` (Introduction, the OpenSpec page, the Changelog page and Real
Numbers; `mintlify-doc-sync` skill and `release-checklist` apply), `CHANGELOG.md` 0.58.0 entry with a
"Breaking" line, and `CLAUDE.md:644` heading "OpenSpec 1.15 workflows that fight pm's gates" (in the
user-edited area outside the managed block; reworded or deleted).
The `plugin.json` `engines` is not a mechanism for an external CLI, so the statement is documentation
plus the section-1.2 finding line; nothing enforces it. Recommendation: that is sufficient for two users.

## 7. Gate-procedure task list this change needs

CLAUDE.md "The gate procedure" makes these NUMBERED REQUIRED TASKS in the change's `tasks.md`:
1. Call-site completeness sweep, per capability, derived mechanically. Specific lists:
   `rg -n "/opsx:"` over `scripts/lib commands skills agents README.md`; `rg -n "\.conductor"` and the
   `path.join` form; `rg -n "pmVersion" scripts/lib`; `rg -n "execFileSync\(\"openspec"`;
   `rg -n "isDirectory\(\)" scripts/lib/tool-currency.mjs scripts/lib/openspec-addenda.mjs` (the symlink
   defect, which would be missed if left to memory). Inverses: "emit op name" vs none needed; "write
   stamp" vs no reset; "retire drift check" has no un-retire; "set env" has no unset.
2. Verify each task against ITS commit (`git show --stat <sha>`): matters here because step 2.2
   routes nine sites in separate commits.
3. `<!-- pm:lifecycle -->` on the archive task and any bookkeeping task.
4. `update-epic openspec-2-compat --attribute-commit <sha>` per commit (the orchestrator does this; I
   list it, per `agent-startup.md`).
5. Cross-spec review across the three specs (release holds 2+ spec files; reviewers per the `standard`
   dial: one fresh-context reviewer; recommend `thorough` for this release: the path refactor and the
   migration reader are schema-adjacent), then `record-cross-spec-review`.
6. Disposition at the end (`--outcome delivered --reason ... --no-deferrals`, or deferrals naming 0.59.0
   work: prose rewrite, test-literal rewrite, scripted-sequence fixtures).
7. Route what the work taught (tooling friction from this pass: no verb lists versions from `plugin.json`
   history, so `commits.txt` was hand-built; file via `/pm:feedback`, naming it a TOOLING item).
8. Mutation evidence file `mutation-evidence.txt` for EVERY guard: reader (throws / reads other key),
   env function, op-name sweep, paths sweep, golden compare (change one golden byte), idempotence check
   (make `applyMigrations` non-idempotent), twin rung. Guards without a mutant are findings.
Plus the standing gates: Gate 1 on the artifacts before code; Gate 2 on `BASE..HEAD` after; docs after
Gate 2 clean; archive last with the heal order from the `pm-archive-gate` memory.

## 8. Risks, open questions, estimate

### 8.1 Risks (ranked)
1. **The path refactor changes bytes it must not** (rules block, refusals, `ENGINE_IGNORED` feed CLAUDE.md
   and `.gitignore` in every repo). Mitigation: goldens captured BEFORE the refactor; `upgrade` on a current
   repo must diff-empty.
2. **Retiring drift/addenda detection removes behaviour.** Mitigation: Changelog "Breaking"; the support
   line covers the one remaining failure (CLI < 2).
3. **Install-order window:** pm 0.58.0 with CLI 1.17.0, or CLI 2.x with pm 0.57 (emits `/opsx:*`).
   Install 0.58.0, then upgrade the CLI the same day. In global scope the CLI upgrade is per machine.
4. **Phase 0 never exercised a change with tasks, specs and deltas**; parser claims rest on the empty-folder
   trial until the manual 2.1.0 check runs.
5. **Scope:** two of three capabilities are not OpenSpec work. If Gate 1 resists, split `history-fixtures`
   into its own epic under 0.58.0 (registration only). Related (Q9, Rob decides): capabilities 2 and 3
   need no 2.x, so land them on `dev` first and keep only capability 1 on `openspec-2.x`.
6. Harness cost grows by one fixture per release; functional tier only, fixtures tiny.
7. Slash form of skill invocation unverified inside pm (Q1).

### 8.2 Open questions (for Rob)
Q1 slash form vs skill name in prose. Q2 keep an `openspec update --dry-run` hint. Q3 any 2.x stamp to
use (default: no). Q4 tag `local: true` artifacts now. Q5 reader returns only the stamp (default: yes).
Q6 number of distinct rules-block epochs (measured in task 1.2). Q7 scripted-sequence fixture generator
in or out (default: out). Q8 telemetry prefix in agent guidance (default: no). Q9 branch split (8.1 #8).
Q10 review dial for this release (default `standard`; recommend `thorough`).

### 8.3 Test plan
- Default tier: reader table (71), migration twin (71 + about 15 rich), `pm-paths` pinned outputs, ops map,
  env function, addenda caps, support-line branches (<2, >=2, absent, unknown), rules-block byte-identity.
- Triggered tier: functional history harness (71 real upgrades) and the four sweeps (no `/opsx:` in shipped
  surfaces; no `.conductor` outside `pm-paths.mjs`; reader has no imports; env on every `openspec` spawn).
- Manual, on `openspec-2.x`: a real 2.1.0 change with tasks and deltas through `status`, `validate`,
  `archive`; `/pm:sync` registers it; progress counts match.

### 8.4 Task-size estimate (engineer-hours, estimate not measurement)
| Group | Hours |
|---|---|
| 1. Reader module, `applyMigrations` extraction, fixture generator, 71 committed fixtures, goldens, twin + functional file, rich fixtures (about 15) | 7-9 |
| 2. `pm-paths.mjs`, 9 kind-A + 14 kind-B + ~70 kind-C/D + 10 kind-E sites, sweeps | 8-10 |
| 3. `openspec-ops.mjs`, emitters, addenda rewrite, drift retirement, support line, parser check on a real 2.1.0 change | 6-8 |
| 4. Spawn-env fix and sweep | 1-2 |
| 5. Prose (about 31 mentions), README, CHANGELOG, Mintlify, `CLAUDE.md:644`, parity ledger if any file changes | 4-5 |
| 6. Gates, cross-spec review, mutation evidence, release checklist | 5-7 |
Total about 31-41 hours: **above the 8 h openspec threshold, so the lane is right** (openspec, one change,
three specs). The harness and refactor are the bulk; the OpenSpec-2-specific behaviour change is under
10 hours.
