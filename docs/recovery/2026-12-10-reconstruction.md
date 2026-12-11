# pm: reconstruction of 2026-08-29 → 2026-12-09

Written 2026-12-10, read-only, after the session-history loss (`~/.claude/RECOVERY-2026-12-10.md`). Not committed; that waits for Rob.

This note merges two independent passes: the `pm-dev` session and the `pm-deploy` session. pm-deploy's own draft is at `/private/tmp/claude-501/s/823476023249/scratchpad/pm-deploy-reconstruction.md`.

**Sources and their keys.** Each fact below cites one of these:
- **[git]** a commit SHA or PR number on `cfdude/pm`
- **[CL]** `CHANGELOG.md`
- **[S]** `.conductor/state.json`
- **[H]** `~/.claude/history.jsonl`, cited by date (UTC) and session id
- **[Ho]** Honcho `chat`, workspace `personal`

Where sources disagree, git outranks [S], [S] outranks [H], and [H] outranks [Ho]. Anything none of them establishes is written as "unknown".

## 1. Timeline

### Releases

On 2026-08-29 the plugin was at **0.36.0** (`plugin.json` at the last dev commit before 08-30). It is now **0.58.0** (`.claude-plugin/plugin.json`). That gap is 21 releases shipped, plus 0.54.0, which was planned and never released. Every release was a squash PR from `dev` except 0.58.0, which came from `openspec-2.x`. In all, 1,347 commits on every branch were folded into 27 squash commits on main [git].

| Ver | Date | PR | Headline [CL] | Merge SHA |
|---|---|---|---|---|
| 0.37.0 | 08-31 | #164 | help that answers the question actually asked | bac5466f |
| 0.38.0 | 09-04 | #170 | the record says what actually happened | e077394f |
| 0.39.0 | 09-05 | #171 | things that go missing without anything noticing | b9c5becd |
| 0.40.0 | 09-08 | #183 | the record answers questions about itself | d1a913e1 |
| 0.41.0 | 09-09 | #188 | backlog health + 0.40.0 papercuts | 91a90ffa |
| 0.42.0 | 09-12 | #193 | a deployed checkout is not a workspace | 606ea401 |
| 0.43.0 | 09-14 | #202 | archive gate reads what it writes; gate verdict withdrawable | e1820a9d |
| 0.44.0 | 09-16 | #203 | engine refuses what it cannot read or verify | 43ce7285 |
| 0.45.0 | 09-17 | #209 | commit hook reads whole move; emitted commands run as written | 878075d7 |
| 0.46.0 | 09-18 | #212 | operations ship their inverses | a7b601c2 |
| 0.47.0 | 09-21 | #214 | suite runs in seconds, not minutes | 407e4a91 |
| 0.48.0 | 09-22 | #217 | store seam, unit rung, fixture snapshots | 02ed32ec |
| 0.49.0 | 09-24 | #225 | oldest non-EOL Node; CI over every LTS | e71c63a3 |
| 0.50.0 | 09-25 | #234 (+#235, #238) | 0.43.0 review closed out; commit gate tests the index | 32ccf8b1 |
| 0.51.0 | 10-06 | #240 | tests and records you can trust | af14c617 |
| 0.52.0 | 10-14 | #244 | safe to leave running | 77a9ea27 |
| 0.53.0 | 10-21 | #257 | know where the tokens went | 0c5ac976 |
| 0.54.0 | n/a | n/a | never released; its work was folded into 0.55.0 (`CHANGELOG.md:103`) | n/a |
| 0.55.0 | 11-12 | #277 | boards, release plan, the 0.54.0 work | f02578c7 |
| 0.56.0 | 11-17 | #282 (+#283) | release planning taxonomy | b1dadc7c |
| 0.57.0 | 12-03 | #287 | OpenSpec addenda (#262) + stop-and-escalate floor | 824e8d33 |
| 0.58.0 | 12-05 | #293 (merged 12-06 03:25Z) | OpenSpec 2.x only | 2f6a97e2 |

Two other PRs: #258 (CodeRabbit note in CLAUDE.md, `e427ee25`, 11-01) was merged. #221 (a throwaway CI check) was closed without merging [git].

### What Rob drove, by period [H]

- **09-01 → 09-30** (session `6e8d4b47`):
  - per-verb `--help` and an `llms.txt` pointer in the emitted CLAUDE.md;
  - grouped releases;
  - a fleet upgrade via headless `claude -p` (09-06/07);
  - an "About the Author" section on pm-plugin.dev (09-17);
  - the slow-suite root cause (09-18 → 0.47.0);
  - the Node support policy (09-23 → 0.49.0);
  - backlog triage of 50 items (09-28; artifact `QWNBfNzwyBcq9GbtS7TWJC`).
- **09-30 → 10-09** (`b75b86a0`): themes A and B, and the "conductor tells the truth" re-review.
- **10-07** (`221f68c1`): cut 0.51.0, and evaluate the OpenSpec 1.14 workflows. That evaluation became epic `openspec-1-14-workflows-evaluation`, now **paused** [S].
- **10-07 → 12-07** (`9adc0bf5`, "pm-dev", the main session):
  - 0.52.0 autonomous run and 0.53.0 grouping (10-14);
  - two power failures, with a verify-and-resume (10-17);
  - Highway-repo upgrades to 0.53.0 (10-30);
  - taxonomy and release-plan design (11-11/12);
  - OpenSpec 2.0 planning (11-18);
  - global-install architecture (11-22/23);
  - issue close-out (12-03);
  - CodeRabbit review (12-04);
  - OpenSpec 2.x install request (12-06);
  - "stop agents, I need to reboot" (12-07 00:45, the last work prompt).
- **10-14 → 12-03** (`ec4ad3d0` / `e7a620f2` / `004af9c4`, "pm-deployer"): deploys driven over cross-session messages. Rob gave explicit approval on 10-17 to run anything pm-dev sends.
- **10-20 → 10-23** (`4bf8aac0`): an overnight 0.53.0 sprint (readout artifact `W5wYaxHN7hdXJm2wevHR52`), plus a context/usage study. That study led to "fresh session or subagent per epic; model and effort chosen per role".

### Archived epics [S]

| Month | Archived | Delivered | Superseded | Declined | Abandoned |
|---|---|---|---|---|---|
| 2026-09 | 176 | 134 | 39 | 2 | 1 |
| 2026-10 | 67 | 64 | 2 | 1 | 0 |
| 2026-11 | 17 | 15 | 2 | 0 | 0 |
| 2026-12 | 3 | 3 | 0 | 0 | 0 |

Every openspec-lane epic delivered in this window has a Gate 2 pass recorded [S]. There are 38 OpenSpec archive directories dated 2026-08-30 or later, from `2026-09-08-record-answers-for-itself` to `2026-12-05-openspec-2-compat`, and no active changes (`openspec/changes/` holds only `archive/`).

## 2. Where it stands today (checked read-only on 2026-12-10)

| Item | State | Source |
|---|---|---|
| Branch | `dev` @ `753d6657` (12-05, "archive release-0-58-0-cut"). One bookkeeping commit ahead of `main` @ `2f6a97e2`. Working tree clean, no stash, one worktree. | `git status`, `git log` |
| Remote branches | `dev`, `main`, `openspec-2.x`, `rc/0.53.0` | `gh api repos/cfdude/pm/branches` |
| Stale branches | `openspec-2.x` is fully merged (empty diff to main, via #293). `rc/0.52.0` (local only) and `rc/0.53.0` (local and remote) are superseded by #244 and #257; no file exists only on them. | [git] |
| Open PRs / issues | 0 PRs. 37 open issues (#208–#292). **#267–#292 (19 issues) are not mirrored as epics**, so a `/pm:sync` is owed. | `gh issue list` vs [S] `externalId` |
| Repo integrity | `git fsck --no-dangling`: clean | run 12-10 |
| Assertion tests | **3204/3204 pass**. 72–86 s warm, 130–159 s cold; peak RSS 220–225 MB. Both sessions ran it. | `node --test scripts/test/unit/*.test.mjs scripts/test/assert/*.test.mjs` |
| Functional / sweeps | not run (they run real git; they are certify-triggered) | n/a |
| Toolchain | node v26.14.0, bun and npm present in `/opt/homebrew/bin`. **`openspec` CLI is not installed**: not on PATH, and bun has no global packages. pm 0.58.0 requires 2.x, so every OpenSpec-lane action is blocked. | `command -v` |
| Conductor | Active epic: none. Detour stack: empty. `reconcileNeeded`: none. 368 epics: 329 archived · 17 planned · 16 untriaged · 5 later · 1 paused. | [S] |
| Open roadmap | **0.59.0**: `pm-folder-consolidation` (P1, planned; `.conductor/` → `.pm/`). **0.60.0**: `pm-global-install` (P1, depends on 0.59.0) and `pm-session-start-maintenance` (P1). Not in any release: `fresh-session-and-model-per-role-dispatch` (P1, planned). | [S] `.releases[]`, `.epics[]` |
| Mission | Set 2026-11-12. No milestone. No initiatives recorded. | [S] `.mission` |

### Bookkeeping drift (each needs a write, so none has been done)

1. `pmVersion` is **0.57.0** while the plugin is **0.58.0**. This repo has not been through `/pm:upgrade` for 0.58.0 [S, `plugin.json`].
2. Releases **0.56.0 and 0.58.0 have no delivered stamp** [S `.releases[]`].
3. `.releasePlan.here` still reads **0.55.0** [S].
4. The last line of `.conductor/detours.log` is an **AUTO-DETOUR on `openspec-2-compat` (12-06, `57897e85`) that was never retracted**. Every earlier AUTO-DETOUR in Nov was retracted as "epic work". Note that #290 says `retract-detour` cannot retract AUTO-DETOUR rows.
5. `openspec-1-14-workflows-evaluation` is **paused** with no detour frame [S], even though 0.58.0 made OpenSpec 2.x the only supported version. It is probably obsolete; that is a judgment, not a fact.
6. `.conductor/honcho-memories.log` has had no entries since 09-15, although detours were pushed after that. Whether the Honcho lines were written directly instead is unknown.
7. The default test tier takes 72–159 s. Global CLAUDE.md says this tier should finish "well under a minute".

## 3. Open threads (asked for, outcome not on disk)

| Thread | Asked | What is known |
|---|---|---|
| Install OpenSpec 2.x with bun | [H] 12-06 23:38 | It was still on 1.17 then (Rob wrote "1.7"). **Today the CLI is absent altogether.** Whether the install was ever attempted is unknown; the restore may have removed it. pm 0.58.0 requires 2.x. |
| "everything here should be updated" (plugins) | [H] 12-06 23:37 | Unknown. |
| Fleet upgrade of other repos to 0.57.0 / 0.58.0 | [Ho] 12-05 says it started in the background with many repos skipped | Results unknown. Repos still on old versions would show on the next `pm-fleet-upgrade` sweep. |
| Subagent inherits global CLAUDE.md (prerequisite for `pm-global-install`) | [H] 11-22 | Honcho's session map has an `inherit-test` scratchpad under a pm session. The injected Honcho summary says it was confirmed. No file records it, so treat it as **unverified** and re-run it before the 0.60.0 design. |
| Review the Claude Code changelog for useful features | [H] 11-22 | Unknown. |
| Close GitHub issues whose work is done | [H] 12-03 | #262 closed with 0.57.0 [Ho]. The rest is unknown; 37 issues are open today. |
| CodeRabbit comments on pm and pm-docs PRs | [H] 12-04 | [Ho] 12-05: one valid finding, fixed in pm-docs PR #71. The rest is unknown. |

### Machine-level dependencies (reported to the `maintenance` session, 2026-12-10)

Per `~/.claude/RECOVERY-2026-12-10.md`, these are maintenance's to fix, not this session's:
- **OpenSpec 2.x CLI not installed.** This blocks all OpenSpec-lane work, including 0.59.0, `/pm:upgrade` and the fleet upgrade. Both pm-dev and pm-deploy reported it to maintenance (pm-deploy's message was 4dcb9f5e). **Update 12-10:** maintenance installed OpenSpec 2.3.0 at `~/.bun/bin/openspec`, `~/.bun/bin` was missing from running sessions' PATH; maintenance symlinked it into `~/.local/bin`, and `command -v openspec` now resolves. **Resolved.**
- **Honcho MCP tools failing.** `search` and `query_conclusions` error out; `chat` works.
- **MCP servers refusing connections** (ECONNREFUSED), among them mcp-datetimeday and perplexity. **Update 12-10:** PM2 restored; reconnect with `/mcp`. Honcho search is still open with maintenance.

### LaunchAgents and the planned ~/Documents/Repos move (maintenance, 2026-12-10)

- **pm uses no LaunchAgent or scheduled job.** `rg` finds no launchd references in the repo, and nothing in `~/Library/LaunchAgents` runs pm. Rob's freeze on launchd schedules therefore blocks nothing here.
- **The move of `~/Documents/Repos` to the home folder is pending; maintenance coordinates it.** Don't add new hardcoded `~/Documents/Repos` paths. The ones in the repo are inert text: docs, test evidence, `evals/tests/test_provenance.py` (a fake `/Users/x/...` path) and the `scripts/test/fixtures/` JSON. None of them resolves at runtime.
- **Path-keyed things that the move will orphan** (reported to maintenance):
  - this project's Claude memory dir `~/.claude/projects/-Users-robsherman-Documents-Repos-pm/`;
  - the Honcho per-directory session mapping (`robsherman-pm`);
  - the `project` key in `history.jsonl`.

## 4. Recommended next batch (priority order)

1. **Restore the toolchain.** Rob installs the OpenSpec 2.x CLI (`bun add -g @fission-ai/openspec@latest`; confirm the package name first) and reloads the plugin. Everything after this depends on it.
2. **This repo's bookkeeping:**
   - `/pm:upgrade` (0.57.0 → 0.58.0)
   - stamp 0.56.0 and 0.58.0 as delivered
   - fix `releasePlan.here`
   - retract or resolve the 12-06 AUTO-DETOUR
   - decide the paused 1.14 epic
3. **`/pm:sync`** to mirror #267–#292, then triage them along with the 16 untriaged epics. Several (#285, #286, #289, #290, #292) are bookkeeping bugs a patch release could bundle.
4. **Fleet check — ON HOLD until maintenance says the `~/Documents/Repos` move is done.** pm-deploy is holding the 0.58.0 + OpenSpec 2.x fleet upgrade, because upgrading repos that are about to change path would orphan their memory and Honcho mappings. The move decision reached us through maintenance and is not yet confirmed by Rob or in the recovery doc. When it resumes, use the `pm-fleet-upgrade` skill: find which pm repos are behind 0.58.0. Exclude `weekly-product-updates` ([H] 10-17). This can run in parallel with 2 and 3.
5. **Branch cleanup:** delete `openspec-2.x`, `rc/0.52.0` and `rc/0.53.0`, per Rob's 09-17 rule of dev/main only.
6. **0.59.0: `pm-folder-consolidation`** (openspec lane; full spec → Gate 1 → apply → Gate 2). Before designing 0.60.0, re-run the subagent global-CLAUDE.md inheritance test.

## 5. Gaps

- **Lost:** every session transcript from 08-30 to 12-09, and therefore every reasoning trail behind a commit and every unreported subagent result.
- **Paste-cache missing** for most pastes on 11-11/12 and for 11-23 04:21. Rob's taxonomy and release-plan feedback survives only as he summarised it in the typed prompts.
- **Honcho:** `search` and `query_conclusions` returned errors on 12-10; only `chat` worked. Honcho has little for Sep–Oct.
- **Discarded as contradicted or uncorroborated** (do not re-import):
  - [Ho] said 0.58.0 was not cut. Git shows it was (#293, `2f6a97e2`).
  - [Ho] cited commit `2b32250` as this repo's 0.58.0 upgrade. That object does not exist here; it belongs to another repo's fleet upgrade (found by pm-deploy).
  - [Ho] described "allowed-paths commits / never pushed / token counts". That is fleet-upgrade behaviour in *other* repos, with no file in this repo to back it.
  - The injected session summary said a global OpenSpec/pm install and a 29-repo fleet pass had happened. [S] shows `pm-global-install` as **planned**, and the CLI is absent.
- **Changed during reconstruction:** a reading subagent ran `git fetch --all --prune`. That updated remote-tracking refs and dropped `origin/rc/0.52.0`, which `gh api` confirms was already deleted on GitHub. Nothing on GitHub changed, and no file, local branch or state changed. The two sessions also overwrote each other's draft of this note once; pm-deploy restored it byte-for-byte, and this version is the merge.

## Addendum — 2026-12-11 (corrections after the second pass)

- **Fleet upgrade already ran.** 26 `.conductor/state.json` files under `~/Repos` and `~/Servers` read `pmVersion` 0.58.0, committed 2026-12-06 (e.g. `~/Servers/infra-playbooks` `d095b0e`). Behind: `~/Repos/highway-snowflake` 0.56.0, `~/Repos/highway-all-meetings` 0.57.0, `~/Servers/market-intelligence` 0.57.0 (excluded by Rob 2026-11-18). Source: `jq .pmVersion` over each state.json. The "fleet upgrade on hold" item above is stale.
- **Subagent inheritance test was recorded.** `docs/superpowers/plans/2026-11-17-openspec-2-upgrade/plan.md` records it as verified 2026-11-22 (one sample each, with a control). Re-run is still prudent before 0.59.0.
- **The 11-23 04:21 pastes exist** in `~/.claude/paste-cache/` (`a40bed4b`, `810367b6`, `5b79b732`); only `25c145a0` (11-22 18:10) is truncated at 4 KB.
- **pm's own OpenSpec files are still 1.x-generated.** `.claude/skills/openspec-*/SKILL.md` carry `generatedBy: "1.17.0"` and `.claude/commands/opsx/` still exists, although the CLI is 2.3.0 and pm 0.58.0 is 2.x-only. Plan Phase 2 (move pm itself to 2.x) is not done.
- **0.58.0 did not tag machine-local paths** (`local: true`) in `scripts/lib/pm-paths.mjs` as its design recommended; `LAYOUT.current` is still `.conductor` (line 21). 0.59.0 must do both.
- **#288 part 1 shipped** in 0.58.0 (`scripts/lib/rules.mjs:481,488`); part 2 (migration commit must stage `.conductor/` deletions) belongs to 0.59.0.
- **Branches:** `openspec-2.x`, `rc/0.52.0`, `rc/0.53.0` deleted 2026-12-11 after verification: each tip is an ancestor of its release PR head (#293, #244, #257) and each PR head's tree equals its squash commit on `main`.
- **Inward sync done 2026-12-11:** 23 issues (#267–#296) registered as untriaged epics; #264 watermark refreshed. #294–#296 were filed 2026-12-11 ~17:33Z by `cfdude` from a session other than pm-dev (unknown which).
- **Honcho** `chat` returned no information for pm in Nov/Dec; config reported session `robsherman-frame-09b`. No Honcho claim verified.
- **Bookkeeping done 2026-12-11 (Rob's "go"):** #248 closed as completed after verifying the conditional rules block in a fresh repo; `openspec-1-14-workflows-evaluation` archived as superseded; releases 0.56.0 and 0.58.0 marked delivered (squashes `b1dadc7c`, `2f6a97e2` on `main`); 0.54.0 left undelivered (retired, never cut); plan marker moved to 0.58.0; the Dec 6 AUTO-DETOUR for `57897e85` retracted (it is an attributed `openspec-2-compat` commit). #290 turned out narrower than filed: `retract-detour` without `--minimal` does retract automatic rows.
