# Tasks

## Commit mechanics

- **Branch.** `openspec-2.x` (confirm with `git branch --show-current`). Release 0.58.0 only; no `.pm/` work.
- **TDD.** Every behaviour task is RED then GREEN. Save the failing run as `red-<task>.txt` beside this file and land it in
  ONE commit with its GREEN. RED notes are task-relative ("fails after 1.2"), never "fails today". A task labelled
  **CHARACTERIZATION** is a refactor guarded by a golden or test that is already green: it has no `red-<task>.txt`; its guard is proven by
  the mutation pass (R.8), not by a failing first run.
- **Goldens are re-baselined, with the diff reviewed, after groups 3 and 5** (tasks 3.7 and 5.5): group 2 is byte-identical on every
  PATH-BEARING byte, groups 3 and 5 deliberately reword rules, brief and floor text (design D7 "Byte-identity is scoped").
- **Rungs.** A VALUE the engine produced is a UNIT test (`scripts/test/unit/`, `unitTest()`); BYTES on disk (fixtures, docs,
  README, rules text files) are the assert rung (`scripts/test/assert/`); real git or a process is functional
  (`scripts/test/functional/`, twin of the same id); sweeps over source are `scripts/test/sweeps/`. See `.claude/agent-startup.md`.
- **A deleting task lands its test dispositions in the SAME commit.** 3.3 and 3.4 delete the HOLD text and the RESIDUAL code; the tests that pin them are dispositioned by 3.5 and 3.6. Per-commit green is impossible if they land separately, so 3.3-3.6 are written task by task but committed together, or each deleting task carries its own tests.
- **Certify.** Stage exactly, `node scripts/test/drift.mjs --phase pre-commit`, certify each bucket it names, commit plainly. Never `--no-verify`.
- **Changeset.** `.changesets/openspec-2-compat.md`; `CHANGELOG.md` is consolidated at the cut. Zero runtime dependencies in the engine.
- **Order (design D1).** Group 1 harness, group 2 resolver, groups 3 and 4 OpenSpec 2.x, group 5 floor wording, group 6 prose.

## 0. Before any code

- [x] 0.1 **Re-read the source.** The epic has no `externalId`: re-read `plan.md` and `design-0.58.0.md` in
      `docs/superpowers/plans/2026-11-17-openspec-2-upgrade/`, this change's proposal and design, and `openspec/specs/failure-floor/spec.md`.
- [x] 0.2 **Verify the 2.x claims on a real 2.1.0 change** (the Phase 0 trial never did): install 2.1.0 to a throwaway prefix
      (never the global CLI, never `openspec init` in this repo), create a change with tasks, specs and deltas, and record
      `status --json`, `list --json`, `validate --strict` shapes and exit codes; confirm pm's delta-heading parser
      (`spec-sync.mjs`) and checkbox counter (`epic-progress.mjs`) read it, including a multi-line task (the 2.0.0 fix); confirm the
      six default skill names, the `invoke` form (slash command or skill call) a user or agent types for EACH of the six operations on 2.1.0, the Node floor the
      README will state (`engines.node` of the 2.1.0 package; 22.20.0 is the brief's claim), and that `OPENSPEC_TELEMETRY=0`, `DO_NOT_TRACK=1` and `OPENSPEC_NO_UPDATE_CHECK=1` stop network calls
      from `validate`. Save as `verification-2x.txt`. Anything 0.2 does not confirm is marked UNVERIFIED in 3.1 (the `invoke` field) and 6.2 (the Node floor) rather than
      asserted. A claim not confirmed is dropped from the build list, and a parser that
      does not read a 2.1.0 change becomes a task here before group 3.
- [x] 0.3 **Gate 1** over proposal, design, the five spec files and this file (review per the epic's `review` value; the design
      recommends `thorough`). Fix Critical and Important, re-run `openspec validate openspec-2-compat --strict`, then record.
- [x] 0.4 **Cross-spec review** (see R.5) before group 1 starts.

## 1. Frozen reader and history harness (spec: history-fixtures)

- [x] 1.1 RED then GREEN (UNIT): `version-field.mjs` table: ok, suffix ignored, absent (no key, non-string, no semver, `{"version":1}`),
      unreadable (empty, truncated, array, `null`), file `shapeProblem` refuses still yields the stamp. Move `cmpVer` beside it, re-exported by
      `plugin-meta.mjs`. Save `red-1.1.txt`.
- [x] 1.2 Measure the distinct managed-block epochs across the 72 versions (design Q6) and record the count in `design.md`; fall back
      to all 72 `CLAUDE.md` files only if the count makes content-addressing pointless.
- [x] 1.3 RED then GREEN (UNIT/assert): extract `applyMigrations(state, stamped)` from `upgrade`; idempotence test; existing
      upgrade and migration tests pass unchanged. Save `red-1.3.txt`.
- [x] 1.4 Write `scripts/test/fixtures/history/generate.mjs` (Node built-ins, hand-run, never in a default run; flags: default = write fixtures, `--update-golden` = rewrite
      goldens only, the single golden-regeneration mechanism for this change), generate the 72
      fixtures and goldens, hand-build about 15 rich fixtures (one per migration-bearing version), commit them.
- [x] 1.5 RED then GREEN (assert rung): migration twin and reader-table test over every fixture; mutate one golden byte and see
      it fail (R.8). Save `red-1.5.txt`.
- [x] 1.6 RED then GREEN (FUNCTIONAL, same id as 1.5's twin): real `upgrade` twice plus `verify-state` per fixture in a hermetic temp repo;
      second run diff-empty. Record `/usr/bin/time -l` for both tiers in `harness-cost.txt`; fail the task if the default tier adds more than 2 s (a budget measured here, so spec and design cite "measured in task 1.2/1.6" rather than a number
      asserted before the run; the same 2 s is what the R.8 timing mutation inflates).
- [x] 1.7 Migrate the four readers (`migrations.mjs:234`, `briefing.mjs:156`, `changelog.mjs:25`, `board.mjs:433`) to the frozen reader; add the two sweeps
      (reader has no imports; no `.pmVersion` read outside the module, the writer and the allowlist). The ALLOWLIST is named, file and line, not "the allowlist": the writer
      `plugin-meta.mjs:117`, and the post-stamp OUTPUT reads `migrations.mjs:260,262,268,279,324` (they read the stamp `upgrade` just wrote, from the in-memory state, for
      message text). Any other `.pmVersion` read fails the sweep. RED `red-1.7.txt`.
- [x] 1.8 Add the fixture-regeneration step to the `release-checklist` skill (`.claude/skills/release-checklist/SKILL.md`).

## 2. Path resolver (spec: pm-paths-resolver)

- [x] 2.1 **CHARACTERIZATION capture.** Capture goldens from the CURRENT engine before touching any site: the rendered rules block for every platform and opt-in
      combination, the refusal and warning strings pinned by existing tests, the `ENGINE_IGNORED` list, and `upgrade` on a current repo
      (diff-empty). Commit them with the harness from group 1. These are the PATH-BEARING goldens group 2 must keep byte-equal; groups 3 and 5 re-baseline them (3.7, 5.5).
- [x] 2.2 RED then GREEN (UNIT): `pm-paths.mjs` with every export pinned; `constants.mjs` wrappers for the six names; per-call root test.
      Save `red-2.2.txt`.
- [x] 2.3 RED then GREEN (sweep, `scripts/test/sweeps/`): the two sweeps that guard group 2 are written BEFORE any site moves. (a) No `scripts/lib/*.mjs` or `scripts/conductor.mjs` other than
      `pm-paths.mjs` contains `.conductor` outside a comment, allowlisting the migration chain and fixtures; (b) no `path.join(` call includes a `".conductor"` argument outside
      `pm-paths.mjs`. Both start with EVERY current offending file on a per-file allowlist so the suite is green on each commit; each site task below removes its file
      from that allowlist in the same commit, and the allowlist holds only the migration chain after 2.7. RED is `red-2.3.txt`: the sweeps run against the
      unrefactored engine with an empty allowlist and fail naming the files and lines.
- [x] 2.4 Kind A (9 filesystem paths): route each to `recordFile`/`recordDir`, one commit per site with its twin, removing that file from 2.3's allowlist. Include the inline names in
      `store.mjs` `pathOf` (latch, honcho log, session claim). GREEN: the `path.join` sweep (2.3b) passes with an empty allowlist after the last site.
- [x] 2.5 **CHARACTERIZATION.** Kind B (about 14 pathspecs, ignore lines, regexes): `repoRel(...)`; `ENGINE_IGNORED` becomes a function of the layout;
      `gate-guard.mjs` regex from `recordPathRegex()`. The gate-guard adversarial tests pass unchanged. Guard: the 2.1 goldens (already green); no `red-2.5.txt`.
- [x] 2.6 **CHARACTERIZATION.** Kind C and D (about 70 message and `verb-effects` strings): interpolate `repoRel(...)`. Output bytes identical against 2.1's goldens. No `red-2.6.txt`.
- [x] 2.7 **CHARACTERIZATION.** Kind E (10 rules-text lines in `rules.mjs`): interpolate. The rendered block is byte-identical to 2.1's golden; `upgrade` on a current repo writes no diff.
      No `red-2.7.txt`.
- [x] 2.8 Record machine-local artifacts in the `ARTIFACT_LOCAL` side table / `isLocalArtifact` (logs, brief, session claim, `spend/`, `commit-observe.json`, activity segments) with no effect;
      a test pins that the tag changes nothing (path, write and git-ignore treatment). RED `red-2.8.txt`.
- [x] 2.9 **Checkbox-counter parity (found by 0.2, `verification-2x.txt`).** OpenSpec 2.1.0 counts `+`, `1.` and `1)` bullets and `[~]` and `[]` boxes as tasks;
      pm's `epic-progress.mjs` counts only `-`/`*` bullets with `[ xX]` (on an 8-task probe file OpenSpec counted 8 and pm 4). Decide at task start, from the 0.2 record: either match
      OpenSpec's counter (RED then GREEN, UNIT, one table of bullet and box shapes) or state the difference in README and `commands/status.md` and pin it with a test. pm's own tasks.md uses only `- [ ]`
      and is unaffected. Save `red-2.9.txt` if code changes.

## 3. OpenSpec 2.x (spec: openspec-2-support, emitted-instructions)

- [x] 3.1 RED then GREEN (UNIT): `openspec-ops.mjs` frozen map for `propose`, `apply`, `archive`, `sync`, `update`, `explore`; unit test per entry
      (`skill` from 0.2's record; `invoke` from 0.2's record, or marked UNVERIFIED in the entry's comment where 0.2 could not confirm it; 0.2 confirmed only `/openspec-propose`, so the other five `invoke` entries are marked UNVERIFIED). Save `red-3.1.txt`.
- [x] 3.2 RED then GREEN (UNIT, plus a SWEEP over `scripts/`): every engine emitter interpolates the map (`rules.mjs:369`, `briefing.mjs:283`, `subcommands.mjs:604,715`, `openspec-addenda.mjs:44-46`);
      comments that only describe archiving are reworded. Add the `scripts/` sweep (`scripts/test/sweeps/`): the SLASH-FORM PATTERN is `/opsx:[a-z-]+` (any `opsx` slash command, not only
      `archive`); it scans `scripts/` EXCLUDING `scripts/test/`, comments INCLUDED, and its ALLOWLIST is exactly `scripts/lib/openspec-ops.mjs` (the one home of the slash form). Engine hits today:
      the emitters above plus the comments listed in design "Call sites". Update the 35 test lines that name `/opsx:` in `scripts/test/` (a test fixture that feeds task text to the marker
      logic may keep the literal; each such line is listed by derivation at this task, with its reason). Save `red-3.2.txt`.
- [x] 3.3 RED then GREEN (UNIT): `openspecSupportLine()` branches (major 1, major 2, absent, unparseable) and its GUARD ORDER: no `openspec/` directory means NO `openspec --version` probe and NO support
      line (the existence check runs before the version question, the order `briefing.mjs:175-181` and `tool-currency.mjs:266-272` have today); wired where the drift line was.
      Delete `generatedByOf`, `projectOpenspecVersion`, `generatedArtifactsTracked`, `OPENSPEC_GENERATED_PATHS` and the HOLD/diff text, and the now-dead `activeChangeIds` import
      (`tool-currency.mjs:40`); reword the stale comments `git.mjs:330,339,350` and `openspec-validate.mjs:12`. A symlinked-skills fixture emits no drift line. Save `red-3.3.txt`.
- [x] 3.4 RED then GREEN (UNIT): addenda rewrite (unconditional bullets in conditional wording; re-anchored clause with the literal text `the archive skill's post-sync comparison` and no step number;
      the 2.x `update` sentence; byte caps recomputed AS NAMED, EXPORTED CONSTANTS in `openspec-addenda.mjs` (the section cap and the per-bullet cap), with the test importing them AND pinning their numeric
      values); delete RESIDUAL and `PM_OPENSPEC_ADDENDA`; keep MISSING, and drop the `openspec update --dry-run` line `openspec-addenda.mjs:106` appends to it. Save `red-3.4.txt`.
- [x] 3.5 RED then GREEN (assert rung): `commands/upgrade.md` loses step 4 (the drift step) and steps 5 and 6 renumber to 4 and 5 (the "BEFORE step 6" and "step 4" cross-references inside it are fixed);
      rewrite `scripts/test/assert/upgrade-order-doc.test.mjs`, which slices the document between "4. **Act on any OpenSpec drift line" and "5. **Commit what the upgrade just rewrote": it either
      pins that the drift step is ABSENT and the renumbered commit step is present, or is deleted if nothing else in it survives (decide at task start and say which). Save `red-3.5.txt`.
- [x] 3.6 **Test inventory for the deleted drift and RESIDUAL code.** Decide per file, at task start, deleted / rewritten / kept, and record it here. Expected dispositions (the task confirms each from the file):
      `scripts/test/functional/tool-currency.test.mjs` (19 tests, about 10 touching drift/RESIDUAL/HOLD) rewritten down to the support line and the two spawn sites, and its twin
      `scripts/test/assert/tool-currency.test.mjs` (same id: the drift script refuses a functional id with no twin, so the PAIR is edited in ONE commit, or both are deleted in one commit if the whole id
      goes); `scripts/test/assert/openspec-addenda.test.mjs` and `scripts/test/unit/openspec-addenda.test.mjs` rewritten (RESIDUAL cases deleted, MISSING and emission kept);
      `scripts/test/unit/openspec-addenda-rules.test.mjs` kept (rulesBlock's 13th-input contract is unchanged by 2.x); `scripts/test/functional/emitted-invocations.test.mjs` kept, with the
      `.claude/skills/openspec-bulk-archive-change/SKILL.md` fixture (~:3055) removed or repointed, since no engine path reads that file any more; the fixtures
      `scripts/test/fixtures/git-gateway-repo.mjs` (the `.claude/skills` and `.claude/commands/opsx` lsFiles op, :284) and `scripts/test/fixtures/git-gateway-capture.json` (the matching
      capture, :385) lose that op TOGETHER, and the capture is regenerated, never hand-edited. Also key a judged entry for `openspecSupportLine` in `scripts/test/sweeps/output-interpolations.judged.mjs` (:832 keys the deleted `openspecCurrencyLines()`). `openspecSupportLine` and the addenda use ONE directory predicate (`statSync().isDirectory()`), and each caller of the stamp reader keeps its own `absent` fallback (`changelog.mjs:25` null, `board.mjs:433` `pluginVersion()`, the migration gate `0.0.0`). Run the drift script after each deletion.
- [x] 3.7 **Size checks and golden re-baseline (group 3).** (a) Run `node scripts/conductor.mjs overhead --json` and record the WHOLE rules block bytes before and after group 3 (the unconditional
      addenda section grows every `openspec/` repo's block); (b) assert the session brief stays within `BRIEF_BYTE_CAP` (`scripts/lib/session-cost.mjs:25`, 16384) in the fullest brief fixture with the
      support line present; (c) re-baseline the 2.1 goldens (`generate.mjs --update-golden` for the history goldens; the hand-regenerated `scripts/test/fixtures/rules-0.5*.txt` captures per their
      assertion messages) and REVIEW the diff: only wording the group-3 specs name may differ (skill names for `/opsx:`, the addenda section, the drift line removed); a changed path-bearing line is a defect.
- [x] 3.8 Refresh this repo's managed `CLAUDE.md` block with the `rules` verb, never by hand; the `CLAUDE.md:651` heading "OpenSpec 1.15
      workflows that fight pm's gates" is reworded or removed (user-edited area, outside the managed block).
- [x] 3.9 **Lesson and skill text that name RESIDUAL.** Amend `docs/lessons/a-clause-kept-in-a-tool-generated-file-has-no-home.md` (its `rule:` line 6 and `enforced_in:` line 7 cite the RESIDUAL report; its
      `detect:` matcher on `openspec-archive-change/SKILL.md` is re-decided: keep it only if that file can still be edited in a 2.x repo), `docs/lessons/README.md:26` (the table row) and
      `skills/dogfooding/SKILL.md:41` (the sentence that says `openspec update` overwrites them). Re-run the lessons index check the repo uses.

## 4. Spawn env (spec: openspec-2-support)

- [x] 4.1 RED then GREEN (UNIT): rename `validateSpawnEnv` to `openspecSpawnEnv`, set the three variables over any input (0.2: `OPENSPEC_NO_UPDATE_CHECK=1` alone does NOT stop the telemetry call; `OPENSPEC_TELEMETRY=0` or `DO_NOT_TRACK=1` does, so all three stay set), apply at the validate site and the
      `--version` fallback; update `scripts/test/assert/gate1-validate-guard.test.mjs` (no alias). Save `red-4.1.txt`.
- [x] 4.2 RED then GREEN (sweep, via `fixtures/spawn-derivation.mjs`): every `execFileSync("openspec"` passes `env: openspecSpawnEnv(`; the existing
      "exactly two spawn sites" assert in `tool-currency.test.mjs` stays green. Save `red-4.2.txt`.

## 5. Floor wording, issue cfdude/pm#288 (spec: failure-floor)

- [x] 5.1 RED (UNIT, `scripts/test/unit/stop-and-escalate-floor.test.mjs`): the claim list line 22 and a new assertion require
      "At or above that tier: ask the user" and forbid "Already at that tier" on every platform; the 750-byte cap test stays. Save `red-5.1.txt`.
- [x] 5.2 GREEN: `scripts/lib/rules.mjs` (the `mustSay` entry at line 479 and the text at line 486); re-measure the rendered item with the unit test's own helper
      (`itemBody(gateProcedureLines(platform).join("\n"), 9)` plus the trailing newline, `scripts/test/unit/stop-and-escalate-floor.test.mjs:32-41`): 748 bytes on every platform before,
      749 expected after, cap 750 (the 750 cap test is :69-73). The 748 is the ITEM; the 0.57.0 changeset's "+748" is the `rules:the-gate-procedure` SURFACE growth 12,537 to 13,285 that
      happens to equal it. If the new figure is not 749 on all three platforms, stop and raise it. Refresh the managed `CLAUDE.md` block with the `rules` verb.
- [x] 5.3 Mirrors, found with `rg -n "Already at that tier" .` (not from memory). Today it lists `skills/conductor/SKILL.md:635`, `commands/epic.md:1120`, `commands/status.md:599`,
      `scripts/lib/rules.mjs:479,486`, the unit test claim list `:22`, and `CLAUDE.md:348`, which is INSIDE the managed block and changes only through 5.2's `rules` refresh, never by hand
      (it is the managed-block mirror the spec names). A FILE-rung assertion that each of the three shipped mirrors and the managed block carries the claim and none keeps the old wording. Re-run `node scripts/conductor.mjs overhead` and update the README surface row if it moved.
- [x] 5.4 Fix `design-0.58.0.md` line 210's 0.59.0 note: the `.conductor/` to `.pm/` migration commit covers BOTH pathspecs (the issue's second half).
- [x] 5.5 **Golden re-baseline (group 5).** Re-run `generate.mjs --update-golden` and regenerate the `rules-0.5*.txt` captures that contain item 9; REVIEW the diff: the only changed line
      is the item-9 sentence ("Already at" to "At or above"); anything else is a defect to explain.

## 6. Prose, README, docs (after group 3 is green)

- [x] 6.1 Name the operation and its `openspec-*` skill in the roughly 31 shipped mentions (`README.md`, `commands/{status,epic,upgrade,sync,cross-spec-review}.md`,
      `skills/`, `agents/reconciler.md`), derived with `rg -n "/opsx:" commands skills agents README.md`. RED: the shipped-surface sweep (zero `/opsx:` outside the
      allowlist) fails first. Save `red-6.1.txt`.
- [x] 6.2 README: the 2.x-only statement (DD section 6 draft), the Node floor (22.20.0 only if 0.2 confirmed it, else marked UNVERIFIED and cut), the unsupported-stores sentence, the telemetry gap (Q8),
      and the rewritten "Tool currency" passage: all of `README.md:1921-1955` (the drift and `--dry-run` bullets, the "about 260 bytes ... RESIDUAL" and MISSING prose, the closing
      "cannot tell" sentence) is rewritten to the 2.x behaviour; no `openspec update --dry-run` nudge survives (design D3).
- [x] 6.3 `.changesets/openspec-2-compat.md` with a Breaking line; claim any new command, skill or agent file in `docs/parity-ledger.json` (none expected; state it).

## R. Required task items (CLAUDE.md "The gate procedure", items 1 to 9)

- [x] R.1 **Call-site completeness sweep** (item 1), derived mechanically with `rg`, never from this list, then compared with design.md "Call sites". Per capability:
      `rg -n "/opsx:" scripts commands skills agents README.md`; `rg -n "\.conductor" scripts/lib scripts/conductor.mjs` and `rg -n 'path\.join\([^)]*"\.conductor"' scripts`;
      `rg -n "pmVersion" scripts/lib`; `rg -n 'execFileSync\("openspec"' scripts/lib`; `rg -n "isDirectory\(\)" scripts/lib/tool-currency.mjs scripts/lib/openspec-addenda.mjs`
      (the symlink defect; the `openspec-addenda.mjs:112` `hasOpenspecDir` hit is a different call and stays); `rg -n "Already at that tier" .` (expect the `CLAUDE.md:348` managed-block hit);
      `rg -n "validateSpawnEnv" .`; `rg -n "\.pmVersion" scripts/lib` against 1.7's named allowlist. State where each rule holds and justify each omission (shipped markdown keeps
      `.conductor/` until 0.59.0; `openspec/specs/` keeps historical `/opsx:archive`). Name each inverse and justify the unshipped ones (design "Inverses"). A DATA reference
      is a call site too: for every field this change adds that holds another record's id (none expected), enumerate write, read and remove.
- [x] R.2 **Verify against the commit** (item 2): `git show --stat <sha>` per task; every file the task claims is in THAT commit. Group 2 routes about 9 sites in
      separate commits, which is where an aborted `git add` would hide a missing file.
- [x] R.3 **Lifecycle marker** (item 3): the marker is the HTML-comment form `pm:lifecycle` and must start the task text, so match it ANCHORED to a task line:
      `rg -n "^- \[.\] [A-Z][.0-9]* <!-- pm:lifecycle" openspec/changes/openspec-2-compat/tasks.md` lists R.6 and C.1 only. (An unanchored `rg "pm:lifecycle"` also matches this R.3 line,
      which is why R.3 never writes the marker's closing characters: the engine reads the literal marker anywhere on a line.)
- [x] R.4 **Attribute every commit** (item 4): `update-epic openspec-2-compat --attribute-commit <sha>` in landing order (the orchestrator records it); never the archive
      move, and not a lifecycle commit made after Gate 2 is recorded.
- [x] R.5 **Cross-spec review** (item 5): this release holds FIVE delta spec files (three new, two modified), so the threshold is met. Before `/opsx:apply`-equivalent
      work on group 1 and after any concurrent amendment, run the `cross-spec-review` skill with fresh-context reviewers (one under `standard`, two under
      `thorough`); split findings into BLOCKS and POLISH; then `record-cross-spec-review <releaseId> --verdict pass|fail --reviewer "<identity>"` with release id `0.58.0` (registered in `state.json` `releases[]`).
- [ ] R.6 <!-- pm:lifecycle --> **Disposition** (item 6): satisfied by C.1. Deferrals to name: the prose and test-literal rewrite and the scripted-sequence fixture generator are 0.59.0
      and later work, held by their registered epics: `pm-folder-consolidation` (0.59.0, planned) and `pm-global-install` (0.60.0, planned), verified with `node scripts/conductor.mjs list`. The
      scripted-sequence fixture generator has NO registered epic today: register it (`add-epic ... --status later`) at closeout or declare it with `--declined-deferral "<what>:<why not>"`.
- [x] R.7 **Route what the work taught you** (item 7), naming each as a practice, tooling friction or process failure, with evidence. Known candidate (tooling friction):
      no verb lists historical versions from `plugin.json` history, so the version list was hand-built; file it with `/pm:feedback`. A practice candidate: the
      "generate fixtures once, commit, no old engines" harness, if it earns a place in `release-checklist` beyond 1.8.
- [x] R.8 **Prove every guard can fail** (item 8, `mutation-pass` skill). Mutate and see a test go red, saving the runs as `openspec/changes/openspec-2-compat/mutation-evidence.txt`:
      reader throws on a bad file; reader reads `version` instead of `pmVersion`; reader gains an import; `applyMigrations` made non-idempotent; one golden byte changed;
      `openspecSpawnEnv` drops one variable; the `--version` spawn reverted to `currentEnv()`; the `/opsx:` sweep (reintroduce one literal); the `.conductor` sweep
      (reintroduce one spelling); a path function returning a different directory; the support line firing on major 2; the addenda caps; the floor claim reverted to
      "Already at that tier"; the byte cap; the default-tier 2 s budget (1.6: inflate the twin past 2 s); the `ARTIFACT_LOCAL` table made to change a path (2.8); the 5.3 mirror assertion (revert one mirror);
      the stamp reader on a `shapeProblem`-refusing file (1.1: make it call `loadState`); the post-sync comparison literal (3.4: reword it); the support-line guard order (3.3: probe before the
      `openspec/` check); the BRIEF_BYTE_CAP assertion (3.7). A surviving mutant is a finding to fix, not a test to delete.
- [x] R.9 **Stop and escalate at the second failure** (item 9): at closeout state each stop that fired (what failed twice, who it went to, the override record if any), or "none".

## G. Gate 2

- [x] G.1 **Gate 2** over `BASE..HEAD`: spec alignment (five specs), byte-identity of the refactor, the instruction-layer law (no network or tracker call in the engine, the
      only spawns are the two sanctioned), zero runtime dependencies, mirrors in step. Record with `--base-sha`/`--head-sha` reaching every attributed commit.

## D. Docs (after Gate 2 only)

- [ ] D.1 Mintlify site (`pm-plugin.dev`): RE-DERIVE the page list with the Mintlify MCP (deployment subdomain `onvex-ai`: `search` for `/opsx:`, `openspec update`, drift,
      RESIDUAL, addenda) rather than trusting this list (Introduction, the OpenSpec page, Changelog, Real Numbers are the expected hits), per the `mintlify-doc-sync` and `release-checklist` skills.

## V. Release discipline (0.58.0, at the cut)

- [ ] V.1 Confirm `.changesets/openspec-2-compat.md` covers every user-facing change, including the Breaking line.
- [ ] V.2 Bump `.claude-plugin/plugin.json` `version` to 0.58.0 at the cut, with the `CHANGELOG.md` entry; no `MIGRATIONS` entry is needed (no `state.json` schema change).

## C. Closeout

- [ ] C.1 <!-- pm:lifecycle --> Archive the change with the `openspec-archive-change` skill, then
      `update-epic openspec-2-compat --status archived --outcome delivered --reason "<why>" --no-deferrals` (or the deferral flags named in R.6).
