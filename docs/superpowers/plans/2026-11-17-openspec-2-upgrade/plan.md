# OpenSpec 2.x upgrade plan

Date: 2026-11-17. Local CLI: 1.17.0. Upstream: 2.0.0 (2026-11-11), 2.1.0 (2026-11-17, latest).
Status: PLAN ONLY. Nothing here is built, registered as an epic, or verified against a 2.x CLI yet.

Sources: two read-only agent passes on 2026-11-17. (1) The OpenSpec release notes and the
`upgrade-to-2` and `upgrade-2-1` pages. (2) A mechanical `rg` map of pm's OpenSpec touchpoints.
Claims marked UNVERIFIED come from release notes only and must be checked against a real 2.1 CLI
in the spike before any code changes.

## What 2.x changes (from the release notes)

- **`/opsx:*` slash command files are gone.** Each has a same-named skill: `/openspec-propose`,
  `openspec-apply-change`, `openspec-archive-change`, `openspec-update-change`,
  `openspec-sync-specs`, `openspec-bulk-archive-change`, and likewise `new`, `continue`, `ff`,
  `verify`, `onboard`. `openspec update` deletes `.claude/commands/opsx/*`.
- **Skills have one real copy in `.agents/skills/`.** Claude Code does not read that folder, so
  `.claude/skills/openspec-*` become symlinks into it.
- **2.1.0 adds global skills.** `init --tools` in a new repo installs globally; `--scope
  project|global` chooses. `openspec update` prompts once per repo (keep in project or go global)
  and records the answer in `openspec/config.yaml` (key name undocumented). With no prompt (CI,
  agent), skills refresh in place. Going global deletes the repo copies.
- **`update` replaces built-in skill folders wholesale.** Edits inside `openspec-*` skill dirs are
  lost. Custom skills with non-built-in names under `.agents/skills/` are never touched.
- **Network.** 2.1 `init` and `update` need git and GitHub for global skills. Telemetry is PostHog
  with an opt-out. `OPENSPEC_NO_UPDATE_CHECK=1` skips the version check.
- **Node.** npm install needs Node 22.20.0+. A standalone executable needs no Node.
- **Retired:** the `delivery` config setting, Amazon Q Developer.
- **Fixed:** `openspec instructions apply` no longer truncates multi-line tasks in `tasks.md`.
- **NOT FOUND in any note (UNVERIFIED, check empirically):** changes to the `status`, `list`,
  `instructions`, `validate`, `archive` JSON shapes; the `openspec/changes` and archive layout;
  `changeRoot` and `planningHome`; the `.openspec.yaml` schema. Both releases say the workflows
  themselves did not change. Absence from release notes is not proof.

## What it breaks in pm

The engine is the smaller problem: it never parses OpenSpec JSON and spawns `openspec` in exactly
two places (`~/Documents/Repos/pm/scripts/lib/tool-currency.mjs:104` validate, `:168` version).
The prose and the generated-file assumptions are the larger one.

| # | Break | Where | Severity |
|---|-------|-------|----------|
| 1 | pm tells agents to run `/opsx:propose`, `/opsx:archive`, and names `/opsx:onboard`, `/opsx:verify`, `/opsx:bulk-archive` in guardrails. On 2.x those commands do not exist. | `~/Documents/Repos/pm/scripts/lib/rules.mjs:369`, `~/Documents/Repos/pm/scripts/lib/briefing.mjs:283`, `~/Documents/Repos/pm/scripts/lib/subcommands.mjs:604,715`, `~/Documents/Repos/pm/scripts/lib/openspec-addenda.mjs:44-46`, plus about 12 command docs, 3 skills, 2 agents, README | High, silent |
| 2 | The addenda detector and drift check assume `.claude/commands/opsx/*` and `.claude/skills/openspec-*` as real, git-tracked files. On 2.x the first is gone and the second are symlinks. | `~/Documents/Repos/pm/scripts/lib/openspec-addenda.mjs:112-148`, `~/Documents/Repos/pm/scripts/lib/tool-currency.mjs:54,190-221,252-253` | High |
| 3 | `scope: global` leaves no repo copies, so drift detection reads no stamp and says nothing, and the fleet differs by machine. | same | High if global is chosen |
| 4 | The addenda clause for the archive skill depends on the generated skill's "step 6" wording; skill names and wording may differ in 2.x. | `~/Documents/Repos/pm/scripts/lib/openspec-addenda.mjs:50-60` | Medium, verify |
| 5 | The Gate 1 validate guard depends on `validate --strict` exit codes, and on `OPENSPEC_TELEMETRY=0` / `DO_NOT_TRACK=1` still suppressing telemetry. If 2.x ignores them, validate may open a network connection again (gh#243). | `~/Documents/Repos/pm/scripts/lib/tool-currency.mjs:93,104` | High, verify |
| 6 | `changeRoot` from `openspec status --change <id> --json` is named in about 12 docs but nothing in the engine verifies that JSON field. | `~/Documents/Repos/pm/agents/reconciler.md:20-21`, `~/Documents/Repos/pm/scripts/lib/rules.mjs:348` | Medium, verify |
| 7 | Layout is hard-coded at `openspec/changes` and `archive/<date>-<id>` with about 12 dependent sites. This predates 2.0 (it also ignores `--store` and a relocated root) and only matters if 2.x moves things. | `~/Documents/Repos/pm/scripts/lib/constants.mjs:73-74` | Low unless the spike finds a move |
| 8 | Delta-spec heading parser and `tasks.md` checkbox parser. | `~/Documents/Repos/pm/scripts/lib/spec-sync.mjs:85-160`, `~/Documents/Repos/pm/scripts/lib/epic-progress.mjs:307-330` | Low, verify against the multi-line task fix |
| 9 | Tests that stub the OpenSpec binary, version path or `generatedBy`, and 81 that read the layout. | `~/Documents/Repos/pm/scripts/test/**` | Follows 1-8 |
| 10 | Fleet: 29 repos each need `openspec update`, which pm never runs. The pm fleet pass does not cover it. | n/a | Process |

Also stale: `~/Documents/Repos/pm/CLAUDE.md:644` heading "OpenSpec 1.15 workflows that fight pm's gates".

## Ordering rule

pm must be made tolerant of BOTH OpenSpec 1.x and 2.x BEFORE the local CLI or any repo is moved to
2.x. The fleet will be mixed for weeks, and a pm that emits `/opsx:propose` to a 2.x repo fails
silently (the agent finds no such command and improvises). 1.x stays supported until the fleet has
moved.

## Phases

### Phase 0: spike (read-only, no repo changes, one agent, about half a day)
Install 2.1.0 to a throwaway prefix (standalone installer with `OPENSPEC_VERSION=v2.1.0`, or
`npm i --prefix <tmp>`; do not touch the global CLI). Work on a COPY of this repo.
1. Record `status --json`, `list --json`, `instructions <artifact> --json`, `validate --strict`
   output and exit codes on a real change, under 1.17.0 and 2.1.0; diff the shapes. Confirm or
   refute break 6 and break 8.
2. Run `openspec update --dry-run`, then `update`, in the copy under `--scope project`. Record
   exactly which files change, whether `.claude/skills/openspec-*` become symlinks, the new
   `generatedBy` stamp location and format, and the config key written. Do the same for
   `--scope global`.
3. Confirm `OPENSPEC_TELEMETRY=0` and `DO_NOT_TRACK=1` still suppress network calls in `validate`
   (run it with the network blocked; time it).
4. Read the generated 2.x `openspec-archive-change` skill and confirm whether the step-6 addendum
   still applies, and what `openspec-verify-change` and `openspec-onboard` say about archiving.
5. Read the pages the agents did not: `docs/cli`, `docs/project-config`, and the release bodies
   for 1.5 (stores), 1.11 (spec diffs, batch status), 1.12 (findings reports), 1.14 (archived
   changes), to decide the "adopt" list below.
Exit: a table of verified breaks and non-breaks. Anything in section "What it breaks" that the
spike does not confirm is dropped from the build list.

### Phase 1: one epic, `openspec-2-compat` (openspec lane, ships before any CLI upgrade)
Work items, each its own task with its own twin and mutation evidence:
1. **One command-name resolver.** A single engine function maps a logical operation (propose,
   apply, archive, onboard, verify, bulk-archive, sync) to the invocation for the detected
   OpenSpec major, using the version `tool-currency.mjs` already reads. Replace every hard-coded
   `/opsx:` literal in the engine emitters. Where the version is unknown, name both forms.
2. **Prose.** The command docs, skills, agents and README name the operation, not a slash form,
   and say "or its `openspec-*` skill on 2.x". A sweep test pins this (the call-site sweep, item 1
   of the gate procedure; derive the list with `rg`, not from this plan).
3. **Addenda rewrite.** The clauses and the residual detector follow the 2.x skill names and
   paths; follow symlinks; the 1.x text stays for 1.x repos.
4. **tool-currency.** Read `generatedBy` from either location, through symlinks. Handle
   `scope: global` explicitly (say "skills are global here, drift cannot be checked from the
   repo"; never claim current). Keep the 1.x path. Update the drift line text.
5. **Telemetry env** stays on the validate spawn; add the 2.x env if the spike finds a new
   switch. Add `OPENSPEC_NO_UPDATE_CHECK=1` to the validate spawn if it removes a network call.
6. **Contract probe for `changeRoot`.** If the spike confirms the field, add one test that pins it
   with a stub; if it does not, fix the docs that name it.
7. Stale heading at `~/Documents/Repos/pm/CLAUDE.md:644`; Mintlify pages and Changelog (the
   `mintlify-doc-sync` skill and release checklist apply, since this is user-facing).
Guard-can-fail: mutate the resolver's version branch and the symlink-following read, and prove a
test fails for each.

### Phase 2: move pm itself
In this repo only: `openspec update --dry-run`, then `openspec update --scope project`, read the
diff (it is the review; `~/Documents/Repos/pm/CLAUDE.md` says edits to generated files are lost),
confirm pm's addenda still hold, commit as its own bookkeeping commit. Then run `/pm:upgrade`.

### Phase 3: fleet
A separate runbook from `pm-fleet-upgrade` (that skill never runs `openspec update`). Per repo, a
sequential headless session, backup first, `--dry-run`, `update --scope project`, commit the
generated files alone, verify the stamp. Skip repos with uncommitted work, detached HEADs, and
`~/Servers/market-intelligence` (Rob is working in it). Highway-owned repos under
`~/Documents/Repos/ListReports/`, `~/Documents/Repos/MBS/` and `~/Documents/Repos/Highway/` are
read-only and never touched. Do this after Phase 1 ships and Phase 2 proves out.

## Features to take advantage of

Confirmed in the notes:
- **`openspec update --dry-run`** (2.1.0): make it the first step in pm's drift guidance
  (`~/Documents/Repos/pm/commands/upgrade.md:78-109`) so the review precedes the write.
- **Custom skills under `.agents/skills/` with non-built-in names are never touched by `update`.**
  That is a supported home for any pm-authored OpenSpec-adjacent skill, in place of text patched
  into generated files.
- **`context` and `rules` in `openspec/config.yaml`** are the documented place for project
  instructions. Candidate: carry a short pointer to pm's gates there, so a repo's OpenSpec agent
  sees them even outside a pm session. Decide after the spike; the CLAUDE.md addenda stay the
  source of truth.
- **Multi-line task fix** (2.0.0): re-check pm's checkbox counting against OpenSpec's own count.

Unread, so not yet a recommendation (spike step 5): stores (1.5), spec diffs and batch status
(1.11), findings reports (1.12), archived changes (1.14). The findings reports and batch status
may overlap pm's cross-spec review and `integrity` output, which is where adoption would pay.

## Open decisions for Rob

1. **Skill scope for pm-managed repos.** Recommendation: `project`. It keeps generated files
   git-tracked and reviewable, keeps the fleet and the second machine identical, and keeps pm's
   drift check working. Global makes behaviour depend on the machine.
2. **Release placement.** Recommendation: register `openspec-2-compat` in 0.57.0 and build it
   first, because it gates every CLI upgrade. 0.57.0 already holds 11 epics, so this is a scope
   call for you.
3. **Support policy.** Recommendation: support 1.x and 2.x together until the fleet is moved,
   then drop 1.x in a later minor with a Changelog line.

## Next steps

1. Run Phase 0 (one agent, read-only). Exit: the verified break table appended to this file.
2. Register `openspec-2-compat` after `/pm:triage` against the backlog (the OpenSpec 2.0
   command-file deprecation is already on the later queue and may be the same ask; if so,
   register with `supersedes` and end the old epic with a disposition).
3. Propose, run Gate 1, build.

---

## Revisions — 2026-11-22 (Rob's review)

Rob's corrections to the plan above. Where they conflict with it, these win.

1. **Skill location is unverified, and probably wrong in the plan.** The `.agents/skills/` finding assumes a default install. Rob always selects the Claude Code tool at init, so skills may land in `.claude/skills/`. The Phase 0 spike is now an EMPTY-FOLDER trial: `openspec init` with the Claude tool on 2.1.0 and on 1.17.0, side by side. Every break-table row about `.agents/` is UNVERIFIED until it runs.
2. **No 1.x compatibility.** Rob and the agent are the only users of pm. pm moves to 2.x outright and says so in the README. Decision 3 (support 1.x and 2.x together) is answered: no. This removes the "tolerate both before moving any CLI" ordering rule.
3. **Branch.** All 2.x work happens on a new branch `openspec-2.x`, cut from `dev`, and merges only after it is verified. It starts only after everything pending is merged and the fleet is upgraded to the current pm.
4. **Distance from OpenSpec (the principle).** pm must not modify or store files inside an OpenSpec-owned folder. Every future OpenSpec change that rewrites those files would force a recovery. pm's own files live in a pm-owned folder (`.pm/`).
5. **Global install, a candidate feature.** pm skills and instructions install globally, with only local override files in `.pm/` per project. The fleet upgrade then stops treating every project as its own install. This is a design question for a later epic, not part of the 2.x compat work.
6. **Skill scope** (decision 1) is subsumed by items 4 and 5: pm stays out of OpenSpec's files either way.

---

## Phase 0 trial results — 2026-11-22 (VERIFIED against 2.1.0 vs 1.17.0, empty folders, faked $HOME)

Trial dir: `/private/tmp/claude-501/-Users-robsherman-Documents-Repos-pm/9adc0bf5-0482-43ea-87b9-2f805067af02/scratchpad/os2-trial/`. Global CLI untouched (1.17.0). Not tested: a change with tasks, specs or deltas; `update` in global scope; 1.x archive.

- **Rob's question answered: no `.claude/commands/opsx/*` in 2.1.0.** Slash commands are gone; skills are invoked as `/openspec-propose` etc.
- **Default 2.1.0 `init --tools claude` writes NO project skills.** Skills go to `~/.agents/skills/` (real) with `~/.claude/skills/*` symlinks; also `~/.agents/.skill-lock.json`, `~/.config/openspec/config.json`, `~/.local/share/openspec/projects.json`. Project gets only `openspec/`.
- **`--scope project`:** real files in `.agents/skills/openspec-*`, `.claude/skills/openspec-*` are symlinks into them, plus `.agents/skills/.openspec-target` (`claude own-files`). So `.agents/` is canonical even for Claude Code.
- **1.17.0:** 6 real files in `.claude/skills/` and 6 in `.claude/commands/opsx/`.
- **`openspec/` tree is byte-identical** across versions; `changes/` and `changes/archive/` layout unchanged.
- **JSON unchanged:** `list`, `status`, `validate` (incl. `--all`) have identical keys; `changeRoot`, `planningHome`, `artifactPaths` kept. Engine JSON reads are safe.
- **`update` overwrites hand-edits in generated skills silently; leaves custom skills untouched.** `update --dry-run` exists but reports it would write the global config.
- **Version stamp:** 2.1.0 project skills carry no `metadata.generatedBy`; project scope has no lockfile; global lockfile has `ref: v2.1.0`. pm's drift check (reads `generatedBy`) goes blind.
- **Telemetry:** `OPENSPEC_TELEMETRY=0` / `DO_NOT_TRACK=1` still disable telemetry (`dist/telemetry/index.js:63-84`). UNVERIFIED: a separate npm registry version check (`dist/core/version-check.js:66`), switched off by `OPENSPEC_NO_UPDATE_CHECK`, a var pm does not set. Test whether `validate` makes that call before moving (gh#243).

**Consequence for pm:** the default install puts OpenSpec's files in the user's home, which fits Rob's "stay out of OpenSpec's files" principle. pm's drift check, addenda (CLAUDE.md "OpenSpec addenda" patches generated skills), and every `/opsx:*` reference must be redesigned, not patched.

---

## Decision — 2026-11-22 (Rob): global install for both OpenSpec and pm

- OpenSpec 2.x runs in its default global scope (skills in `~/.agents/skills`, symlinked from `~/.claude/skills`). pm moves to a global install too: skills and rules ship once, globally.
- A project only records that pm manages it (`.pm/` marker plus local overrides). Version and file updates happen globally and do not change the project.
- This removes the per-repo `/pm:upgrade` fleet pass for everything except state migrations, and removes the addenda-in-CLAUDE.md patch problem.
- Project-scope installs stay a supported alternative, with the per-project impact that implies.
- Open design questions for the epic: where the managed rules block lives when it is no longer per-repo; how `state.json` migrations run without a per-repo upgrade; how the drift check reads the version (global lockfile `ref`, not `generatedBy`); how two machines stay in step.

---

## Decisions and findings — 2026-11-22 (Rob; global/project split)

**Decisions (Rob):**
1. `/pm:upgrade` goes away as a manual step. A per-repo session-start trigger runs maintenance automatically, so there is no fleet upgrade and idle repos are never touched.
2. The update path must NEVER change shape: a repo 1 or 30 versions behind upgrades itself on its first session, via the newest installed engine, which carries the whole migration chain.
3. Project holds `.pm/` with `state.json` (carries a version), a project config file (artifact preferences), the backlog/release-plan artifacts, and local overrides. Global holds engine, commands, skills, hooks, rules text, and the baseline artifact templates. No cross-project state, ever.
4. Backlog and release-plan artifacts copy from a global template; a project overrides columns/colours/format as a local override, and the upgrade re-inspects the template against the override.
5. Project CLAUDE.md files are not modified. Rules move to global scope.

**Verified 2026-11-22 (claude 2.1.330, fresh headless session, dummy repo with no CLAUDE.md, control run included):**
- A subagent inherits the global `~/.claude/CLAUDE.md` AND a `~/.claude/rules/*.md` file. Canary visible to parent and subagent with the file present; NOT VISIBLE to both when removed. One sample each.

**Changelog read (partly summary-only, versions 2.1.149-2.1.152 and the 1.4M-char page's tail not read verbatim):** no entry found for plugin-shipped rules or CLAUDE.md, so pm must place its own global rules file. Relevant: 2.1.284 symlinked rules prompt for approval; 2.1.325 sandbox refuses writes to `.claude` in added dirs; 2.1.323 `engines["claude-code"]` range in plugin.json; 2.1.152 SessionStart hooks can return `reloadSkills`; 2.1.296 SessionStart behaviour in `-p` sessions; 2.1.271 `omitClaudeMd` implies default subagents load CLAUDE.md.

**Open design points:** (a) global rules apply to every repo on the machine, so the text must be conditional on `.pm/` and small; (b) who writes the global rules file, and does that fit the instruction-layer law; (c) `.conductor/` to `.pm/` move handled by the new engine reading both; (d) freeze the version-field reader and keep every migration, tested against a fixture from each historical version.

## Decisions and results — 2026-11-22 (Rob's review, round 2)

**Registered (state.json, uncommitted):** epics `openspec-2-compat`, `pm-folder-consolidation` (existing, now release 2), `pm-global-install`, `pm-session-start-maintenance`; releases 0.58.0 / 0.59.0 / 0.60.0 (0.57.0 keeps its 11 epics). Triage found no duplicates.

### Three releases, not one
| Release | Content | Unblocks |
|---|---|---|
| 0.58.0 `openspec-2-compat` | OpenSpec 2.x only (no 1.x compat) + ONE path-resolver module (150 hard-coded `.conductor` hits in 34 files of scripts/lib, 8 in conductor.mjs: pure refactor, no behaviour change) + frozen version-field reader + fixtures-from-history harness | the rename becomes a one-line change; every later release is tested against real history |
| 0.59.0 `pm-folder-consolidation` | `.conductor/` to `.pm/`; engine reads both, writes new; rename auto-committed | the global move then touches no tracked files |
| 0.60.0 `pm-global-install` + `pm-session-start-maintenance` | global engine/commands/skills/hooks/rules text; session-start maintenance; thin `/pm:upgrade` | |

### Project footprint
- Everything in `.pm/` is the project's own: TRACKED AND COMMITTED, generated artifacts included (Rob: nothing there we would not want to commit).
- Exception: machine-local runtime files (locks, session claims, cached brief, logs) live under `.pm/.local/`, one gitignore line. They are per-checkout, not project data.
- Maintenance commits touch `.pm/` paths only (pathspec), never the user's staged work. On a protected or default branch it stops and leaves the change staged.
- Risk to watch: merge conflicts on regenerated files (PROJECT.md). Mitigation if it bites: regenerate on conflict.

### Session-start maintenance
- **Repo newer than engine** (pulled from a machine on a newer pm): compare versions; write nothing; tell the agent to update and reload the plugin. No ratchet file. A new repo on an older engine is not this case.
- **Health check** against a manifest baked into the hook: (1) is this project pm-managed (no means ready for `init`); (2) are the hook and the global files in the manifest present. Missing global file: restore from the pre-overwrite backup if one exists, else instruct the agent to restore from Time Machine or other storage. Generated rules are rebuildable from the plugin; the backup protects hand edits.
- Back up any existing pm global file before overwriting. The first write under `~/.claude/` is announced.
- Also: kill switch, dry run, change log in `.pm/`, backup before migrating, lock (two sessions can start in one repo at once), repo content treated as untrusted data, `/pm:upgrade` kept as a thin force/report/dry-run command.
- Brief: measured, no change. Cap is 16,384 bytes (about 4k tokens); the 92 KB is five history lists the cap already shortens (`scripts/lib/session-cost.mjs:25`, `briefing.mjs:131`). Top-of-session text is ~2.7 KB and is never cut. The global rules file is the place a size budget matters (it loads in non-pm repos).

### Fixtures from real history (prototype, scratchpad `fixtures-proto/`)
- 71 of 71 versions (0.2.0 to 0.56.0; no release tags, derived from plugin.json history) built a fixture with that version's own `init`; 71 of 71 migrated to current; second upgrade idempotent for all 71.
- Caveat: init-only fixtures hold no epics, detours, releases or gates, so data-transforming migrations are barely exercised. Stronger fixtures need a scripted verb sequence per version. Also unchecked: `verify-state` after migration, older Node majors, and mid-release capture (first commit per version).

### OpenSpec guidance channel: decision skip
- `context` and `operations.archive|apply.guidance` come only from `<repo>/openspec/config.yaml` (no global source; `openspec update` preserves it). Verify and explore read neither; guidance is advisory. It would make pm write into an OpenSpec-owned file. Global rules carry all four addenda.

### Network rule (gh#243, verified)
- Every OpenSpec command POSTs telemetry to edge.openspec.dev (1.17.0 and 2.1.0); `update` and `version --check` also call the npm registry. `OPENSPEC_TELEMETRY=0` or `DO_NOT_TRACK=1` stops all of it.
- Rule: any engine spawn of `openspec` sets both (plus `OPENSPEC_NO_UPDATE_CHECK=1`); never run `version --check`. Already true for `validate` (`tool-currency.mjs:93`); the `--version` probe at line 168 passes the raw env (safe in practice, untested): fix in 0.58.0.

### Instruction-layer law: proposed amendment (apply in 0.60.0, not now)
Add beside the gate-guard exception in CLAUDE.md: "A second, narrow exception: the SessionStart maintenance hook may write LOCAL files only: the project's `.pm/` and one pm-owned file under `~/.claude/` (plus its backup). It never opens a network connection and never calls an external system, and any `openspec` it spawns runs with telemetry and update checks off."
