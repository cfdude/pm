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
`openspec update --dry-run` hint (Q2: no), including the line `openspec-addenda.mjs:106` appends to every MISSING finding ("Run `openspec update --dry-run` ..."):
it is dropped with the nudge it belongs to. **Call-site order (no `openspec/` directory):** the guard stays FIRST. `openspecSupportLine()` checks
`hasOpenspecDir()` (a `statSync().isDirectory()` check) before it asks for the installed version, so a repo without `openspec/` spawns nothing and emits no support line
(today `briefing.mjs:175-181` and `tool-currency.mjs:266-272` carry the same order; the addenda section is likewise absent).

**D4 Addenda (DD §1.3).** Guardrail bullets emitted unconditionally when `openspec/` exists, reworded to skill names, caps
recomputed; the archive clause re-anchored on "the archive skill's post-sync comparison" (no step number: in 2.1.0 step 6 is
only the summary, the comparison is step 4); the RESIDUAL detector and `PM_OPENSPEC_ADDENDA` registry deleted; MISSING kept
(it reads only the managed block); the "`openspec update` rewrites" sentence replaced by the 2.x fact (replaces built-in
`openspec-*` skill folders wholesale; pm never edits them). The post-sync comparison clause is the literal text pinned in task 3.4
(`the archive skill's post-sync comparison`), so the spec scenario asserts a string, not a paraphrase. The trailing
`openspec update --dry-run` line at `openspec-addenda.mjs:106` goes with D3. The addenda test files and their twins are inventoried in task 3.6.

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
capture). Artifacts that are machine-local are recorded in a side table `ARTIFACT_LOCAL` (queried by `isLocalArtifact`, both in `scripts/lib/store.mjs`) with NO effect (Q4: now); a side table because the `ARTIFACT` entries are the name strings every caller uses as a value. Tests and
shipped prose keep the `.conductor` literal in 0.58.0.
**Byte-identity is scoped.** The refactor (group 2) changes no PATH-BEARING byte: every refusal, warning, ignore line, pathspec and
rules-text line that names a record path is byte-identical to the engine at the start of group 2. It does NOT freeze unrelated wording: groups 3
and 5 of this same release reword rules, brief and floor text (skill names instead of `/opsx:`, unconditional addenda, the drift line removed,
item 9). So goldens are captured at task 2.1 (before any group-2 site is touched), proven byte-equal after group 2, then RE-BASELINED after group 3
(task 3.7) and after group 5 (task 5.5) with the diff reviewed line by line: a changed byte is acceptable only if it is a wording change those groups
specify. Path-bearing lines must not appear in either re-baseline diff.

**D8 Frozen version reader (DD §3).** `version-field.mjs` has zero imports and takes TEXT, returns
`{kind:"ok",version}|{kind:"absent"}|{kind:"unreadable"}`, never throws, reads only top-level `pmVersion` (never `version: 1`),
absent means `0.0.0`. `cmpVer` moves beside it and is re-exported by `plugin-meta.mjs`. Four readers migrate (`migrations.mjs:234`,
`briefing.mjs:156`, `changelog.mjs:25`, `board.mjs:433`); the writer `stampVersion` stays. Reader returns only the stamp (Q5: yes).

**D9 History harness (DD §4).** Fixtures generated once by a hand-run `generate.mjs`, committed; `applyMigrations(state, stamped)`
extracted from `upgrade` (behaviour identical). Rungs: reader table test (unit, every commit); migration twin (assert rung, every
commit); real `upgrade` x2 per fixture plus `verify-state` (functional, triggered); sweeps (triggered). A functional id has an
assertion twin of the same id. Goldens live under `scripts/test/fixtures/history/expected/`; regeneration is an explicit
`generate.mjs --update-golden` run (a flag of the new generator, task 1.4; the repo has no existing golden-update flag: the older
`scripts/test/fixtures/rules-0.5*.txt` captures are regenerated by hand on purpose, per their assertion messages, and task 3.7 and 5.5 name them) and the diff is the review. The rules-block `CLAUDE.md` is committed only per distinct block
epoch; task 1.2 measures the epoch count (Q6), the fallback is all 71 files (about 2 MB).

**D10 Floor wording (#288).** Measured 2026-12-05 with the unit test's own helper (`itemBody(gateProcedureLines(platform).join("\n"), 9)`,
`scripts/test/unit/stop-and-escalate-floor.test.mjs:32-39`, bytes of the item plus its trailing newline, as `floorText` at :41 feeds the 750-byte cap test at :69-73):
748 bytes on each of `claude-code`, `hermes` and `codex`, against a cap of 750. "Already at that tier:" (21 chars) becomes
"At or above that tier:" (22 chars): 749 bytes, one byte inside the cap (1 byte of headroom, so ANY other wording growth in the item breaks it). A review
measured 644/645; that was not reproduced with the helper (a method that drops the numbered title line or counts a different span).
The coincidence that confuses the two figures: the 0.57.0 changeset's "+748 bytes" is the SURFACE growth of `rules:the-gate-procedure`
(12,537 to 13,285 bytes, `CHANGELOG.md:24`), and it equals the item's 748 only because the surface gained exactly the item (the item plus its newline)
and nothing else. Task 5.2 re-measures with the helper and records the figures in the commit message of 5.2. If wording elsewhere in the item
must change to stay inside it, the claim list in the spec is the contract. The managed `CLAUDE.md` block is regenerated with the
`rules` verb, never by hand.

**D11 Existing specs that name `/opsx:archive`.** Normative emitted-text pins are MODIFIED here (`emitted-instructions` location
requirement). The `conductor-record` scenarios use `run /opsx:archive <this change>` as task-text FIXTURE INPUT (the engine
excludes by marker, never by wording), and `gate-integrity`/`epic-disposition` use it as historical rationale; both stay
untouched and the task 4 sweep allowlists `openspec/specs/` and `openspec/changes/archive/`. The 0.59.0 design doc fix
named in #288 (migration auto-commit must cover both pathspecs) is a one-line edit in this change's docs task.

## Call sites (derived with `rg` at authoring time 2026-12-05; task R.1 re-derives them)

- `/opsx:` emitters: `scripts/lib/rules.mjs:369`, `briefing.mjs:283`, `subcommands.mjs:604,715`, `openspec-addenda.mjs:44-46`,
  comments in nine more files (`archive-gate.mjs`, `epic-progress.mjs`, `claim-shape.mjs`, `gate-artifact-evidence.mjs`, `gate-review-writeback.mjs`,
  `update-epic.mjs`, `cross-spec-review.mjs`, `integrity.mjs`, `constants.mjs`, plus the `tool-currency.mjs:13` header); about 31 shipped prose mentions; 35 test lines in 16 files.
- `.conductor` in `scripts/lib` and `scripts/conductor.mjs`: 158 lines in 35 files (`scripts/conductor.mjs` holds 8 of them), five kinds (DD §2.1).
- `pmVersion` reads: `migrations.mjs:234,260,262,268,279,324`, `briefing.mjs:156`, `changelog.mjs:25`, `board.mjs:433`. The four READERS that migrate are the
  `migrations.mjs:234` gate, `briefing.mjs:156`, `changelog.mjs:25` and `board.mjs:433`; the other `migrations.mjs` hits read the stamp AFTER `stampVersion`
  wrote it (output text) and are the sweep's allowlist (task 1.7). Writer: `plugin-meta.mjs:117` `stampVersion`.
- `execFileSync("openspec"`: `tool-currency.mjs:104` (validate; its `env:` is line 106) and `:168` (`--version`; its `env:` is line 170, raw `currentEnv()`).
- `isDirectory()` over symlinked skill dirs: `tool-currency.mjs:216` and `openspec-addenda.mjs:118` (the deleted-scan sites; both deleted with D3 and D4).
  `openspec-addenda.mjs:112` (`hasOpenspecDir`, `statSync(...).isDirectory()` on `openspec/`) is a different call and STAYS.
- `activeChangeIds` import at `tool-currency.mjs:40` is dead once `openspecCurrency` goes (its only use is `:277`); delete the import in 3.3.
- Stale comments to reword: `git.mjs:330`, `:339` and `:350` (`differsFromHead`'s header names `generatedArtifactsTracked`, `generatedBy` and `openspec update`; the probe itself stays), `openspec-validate.mjs:12` (`validateSpawnEnv`).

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
Q5 reader returns only the stamp (adopted). Q6 epoch count measured in task 1.2. MEASURED (task 1.2, 2026-12-05): 72 versions derived from `plugin.json` history (71 at authoring plus 0.57.0, which shipped since), each
generated from the commit that first carried it; 25 distinct managed blocks (also 25 distinct whole `CLAUDE.md` files), 490,980 bytes content-addressed against
998,340 bytes for all 72. About half the bytes and a third of the files, so content-addressing stays and the all-72 fallback is not taken. Q7 scripted fixtures out (adopted).
Q8 no telemetry prefix in agent guidance (adopted). Q9 branch split: NOT resolved in the docs ("Rob decides"); this change keeps all
three capabilities on `openspec-2.x`. Q10 review dial: the design recommends `thorough` (schema-adjacent refactor and reader);
the project dial is `standard`; the epic's own `review` value is the orchestrator's call.
