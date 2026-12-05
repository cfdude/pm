## Context

Authoritative inputs (read from disk 2026-12-05): `docs/superpowers/plans/2026-11-17-openspec-2-upgrade/plan.md` (decisions and
the Phase 0 trial) and `design-0.58.0.md` (section numbers cited below as `DD §n`). This file records the decisions the
specs bind, not the full reasoning; read `DD` for evidence and line references.

Verification status. The CLI installed on this machine is OpenSpec 1.17.0, so no 2.x behaviour can be re-probed here. Every
2.x claim below rests on the Phase 0 trial recorded in `plan.md` (2.1.0 vs 1.17.0, empty folders, faked `$HOME`) and on `DD §0`.
Task 0.2 re-verifies the load-bearing ones on a real 2.1.0 change (with tasks, specs and deltas) BEFORE any parser is declared
unchanged; that run was never done in Phase 0 (DD 8.1 risk 4).

Binding decisions (Rob): no OpenSpec 1.x compatibility; pm never modifies files in OpenSpec-owned folders; pm's own folder
(`.pm/`) is 0.59.0, not here; this change is release 0.58.0 only; branch `openspec-2.x`.

## Decisions

**D1 Build order: harness, resolver, OpenSpec 2.x.** The harness captures goldens from the CURRENT engine, so it is the safety
net the byte-identical refactor needs (DD §0, §2.4). Task groups follow that order.

**D2 No resolver, no version detection (DD §1.1).** `openspec-ops.mjs` is a frozen map `operation -> { skill, invoke }`. Prose
names the skill; the slash form lives only in the map, so a change in Claude Code's invocation syntax is a one-line fix (Q1,
recommendation adopted). Operations: `propose`, `apply`, `archive`, `sync`, `update`, `explore` (the six skills the 2.1.0
default install holds). `onboard`, `verify` and `bulk-archive` are NOT in the default install (DD §0); they appear only in
guardrail bullets, in conditional wording ("if the `openspec-onboard` skill is installed, never run it").

**D3 Retire the project-stamp drift check (DD §1.2).** Delete `generatedByOf`, `projectOpenspecVersion`,
`generatedArtifactsTracked`, `OPENSPEC_GENERATED_PATHS`, the HOLD/diff text and `commands/upgrade.md` step 4. Replace with
`openspecSupportLine()`: installed major below 2 -> one line; 2 or higher, absent, or unknown -> silent ("cannot tell" is never a
claim). The global lockfile is not read (outside the project, OpenSpec-internal, against the distance principle). No
`openspec update --dry-run` hint (Q2: no).

**D4 Addenda (DD §1.3).** Guardrail bullets emitted unconditionally when `openspec/` exists, reworded to skill names, caps
recomputed; the archive clause re-anchored on "the archive skill's post-sync comparison" (no step number: in 2.1.0 step 6 is
only the summary, the comparison is step 4); the RESIDUAL detector and `PM_OPENSPEC_ADDENDA` registry deleted; MISSING kept
(it reads only the managed block); the "`openspec update` rewrites" sentence replaced by the 2.x fact (replaces built-in
`openspec-*` skill folders wholesale; pm never edits them).

**D5 Layout and parsers unchanged (DD §1.4).** `status --json` keys, `changeRoot`, `planningHome`, `artifactPaths` and the
`openspec/` tree are identical on 2.1.0. The engine never reads `changeRoot`, so no JSON probe is added (it would break the
two-spawn-site allowlist). Stores and relocated roots are unsupported and the README says so. Task 0.2 checks the 2.0.0
multi-line task fix against `epic-progress.mjs:307-330`.

**D6 Spawn env (DD §5).** `openspecSpawnEnv` sets all three variables over any input env and is used at both spawn sites.
No alias for the old export name (only one test imports it). Agent-run `openspec` commands are outside the engine; the README
records that gap (Q8: no prefix in guidance).

**D7 Path resolver (DD §2).** Leaf module `pm-paths.mjs` with `LAYOUT = { current: ".conductor", legacy: [] }` and the API
`recordDirName`, `recordDir`, `recordFile`, `repoRel`, `recordPathRegex`, `readCandidates`, `hasRecordDir`. `constants.mjs`
re-exports its six existing names as thin wrappers (about 100 importers untouched). Per-call roots only (0.47.0: no module-level
capture). Artifacts that are machine-local get a `local: true` field in the `ARTIFACT` table with NO effect (Q4: now). Tests and
shipped prose keep the `.conductor` literal in 0.58.0.

**D8 Frozen version reader (DD §3).** `version-field.mjs` has zero imports and takes TEXT, returns
`{kind:"ok",version}|{kind:"absent"}|{kind:"unreadable"}`, never throws, reads only top-level `pmVersion` (never `version: 1`),
absent means `0.0.0`. `cmpVer` moves beside it and is re-exported by `plugin-meta.mjs`. Four readers migrate (`migrations.mjs:234`,
`briefing.mjs:156`, `changelog.mjs:25`, `board.mjs:433`); the writer `stampVersion` stays. Reader returns only the stamp (Q5: yes).

**D9 History harness (DD §4).** Fixtures generated once by a hand-run `generate.mjs`, committed; `applyMigrations(state, stamped)`
extracted from `upgrade` (behaviour identical). Rungs: reader table test (unit, every commit); migration twin (assert rung, every
commit); real `upgrade` x2 per fixture plus `verify-state` (functional, triggered); sweeps (triggered). A functional id has an
assertion twin of the same id. Goldens live under `scripts/test/fixtures/history/expected/`; regeneration is an explicit
`generate.mjs --update-golden` run and the diff is the review. The rules-block `CLAUDE.md` is committed only per distinct block
epoch; task 1.2 measures the epoch count (Q6), the fallback is all 71 files (about 2 MB).

**D10 Floor wording (#288).** The rendered item is 748 bytes today (measured 2026-12-05) against a 750 cap. "Already at that
tier:" (21 chars) becomes "At or above that tier:" (22 chars): 749 bytes, inside the cap. If wording elsewhere in the item
must change to stay inside it, the claim list in the spec is the contract. The managed `CLAUDE.md` block is regenerated with the
`rules` verb, never by hand.

**D11 Existing specs that name `/opsx:archive`.** Normative emitted-text pins are MODIFIED here (`emitted-instructions` location
requirement). The `conductor-record` scenarios use `run /opsx:archive <this change>` as task-text FIXTURE INPUT (the engine
excludes by marker, never by wording), and `gate-integrity`/`epic-disposition` use it as historical rationale; both stay
untouched and the task 4 sweep allowlists `openspec/specs/` and `openspec/changes/archive/`. The 0.59.0 design doc fix
named in #288 (migration auto-commit must cover both pathspecs) is a one-line edit in this change's docs task.

## Call sites (derived with `rg` at authoring time; task R.1 re-derives them)

- `/opsx:` emitters: `scripts/lib/rules.mjs:369`, `briefing.mjs:283`, `subcommands.mjs:604,715`, `openspec-addenda.mjs:44-46`,
  comments in nine more files; about 31 shipped prose mentions; 35 test lines in 16 files.
- `.conductor` in `scripts/lib` and `scripts/conductor.mjs`: 158 lines in 35 files, five kinds (DD §2.1).
- `pmVersion` readers: four (above). Writers: `plugin-meta.mjs` `stampVersion`.
- `execFileSync("openspec"`: `tool-currency.mjs:104` (validate) and `:168` (`--version`).
- `isDirectory()` over symlinked skill dirs: `tool-currency.mjs:216`, `openspec-addenda.mjs:118` (both deleted with D3 and D4).

## Inverses

- Emit an op name: none needed (static map). Set the spawn env: no unset (a spawn that leaks telemetry has no use case).
- Write the version stamp: no reset (a repo is never downgraded). Retire the drift check: no un-retire (the state it measured does
  not exist in 2.x). Add a fixture: removal is a git revert; goldens regenerate with `--update-golden`.
- `LAYOUT.legacy` is empty now; reading a legacy folder is a 0.59.0 operation with its own inverse analysis.

## Risks

1. The path refactor changes bytes it must not (rules block, refusals, `.gitignore` lines). Mitigation: goldens from the CURRENT
   engine first; `upgrade` on a current repo diffs empty.
2. Retiring drift and RESIDUAL detection removes behaviour. Mitigation: the Changelog "Breaking" line and the support line.
3. Install-order window: pm 0.58.0 with CLI 1.17.0 emits skill names that 1.x lacks. Install 0.58.0 and upgrade the CLI the same day.
4. The 2.0.0 multi-line task fix and delta parsing were never exercised against a real 2.1.0 change (task 0.2).
5. Scope: two capabilities are not OpenSpec work. If Gate 1 resists, split `history-fixtures` into its own epic under 0.58.0.

## Questions the design docs leave open (defaults adopted; owner may override at Gate 1)

Q1 skill name in prose (adopted). Q2 no `update --dry-run` hint (adopted). Q3 no 2.x stamp (adopted). Q4 tag `local:` now (adopted).
Q5 reader returns only the stamp (adopted). Q6 epoch count measured in task 1.2. Q7 scripted fixtures out (adopted).
Q8 no telemetry prefix in agent guidance (adopted). Q9 branch split: NOT resolved in the docs ("Rob decides"); this change keeps all
three capabilities on `openspec-2.x`. Q10 review dial: the design recommends `thorough` (schema-adjacent refactor and reader);
the project dial is `standard`; the epic's own `review` value is the orchestrator's call.
