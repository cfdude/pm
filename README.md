<p align="center">
  <img src="img/logo.png" alt="Project Manager (PM) — a lightweight harness above OpenSpec & Superpowers" width="900">
</p>

<p align="center">
  <a href="https://github.com/cfdude/pm/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/cfdude/pm/ci.yml?branch=main&style=flat-square&label=CI" /></a>
  <a href="https://github.com/cfdude/pm/actions/workflows/security.yml"><img alt="Security" src="https://img.shields.io/github/actions/workflow/status/cfdude/pm/security.yml?branch=main&style=flat-square&label=security" /></a>
  <a href="https://github.com/cfdude/pm/blob/main/.claude-plugin/plugin.json"><img alt="version" src="https://img.shields.io/github/package-json/v/cfdude/pm?filename=.claude-plugin%2Fplugin.json&style=flat-square&label=version" /></a>
  <a href="./LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square" /></a>
</p>

# Project Manager (PM)

**A lightweight harness above [OpenSpec](https://github.com/Fission-AI/OpenSpec) and
[Superpowers](https://github.com/obra/superpowers) that keeps a Claude Code project on track —
across detours, context compaction, and however many epics are in flight at once.**

Full documentation lives at [pm-plugin.dev](https://pm-plugin.dev). For AI agents: the site
publishes [`llms.txt`](https://pm-plugin.dev/llms.txt) (a lightweight, ~7KB index of every doc
page) and [`llms-full.txt`](https://pm-plugin.dev/llms-full.txt) (the entire site as one
document, ~200KB — use sparingly, not as a default).

It answers the three questions you lose the moment context gets compacted or an interrupt
derails the session:

1. What were we working on before the detour?
2. What work is currently outstanding?
3. What is the next highest-priority item?

It does this **without becoming a second task tracker**. Stories stay wherever they already
live — OpenSpec `tasks.md`, a Superpowers plan, an external issue tracker. PM owns only what
none of those own: cross-epic **priority/ordering**, an explicit **detour stack**, and **epic
links** — including the reconcile relationship where a detour can invalidate the proposal it
interrupted.

When an epic has children, PM doubles as a **multi-agent harness**: a parent epic's children
run as worktree-isolated, unattended agents converging their work back through sequential
merge — not a metaphor, an actual dispatch-and-converge framework (see `/pm:hierarchy` under
[Commands](#commands) below).

## Why Use Project Manager (PM)?

Not a benchmark — real numbers pulled straight from this repo's own history, verifiable in
`git log`:

- Every multi-agent hierarchy dispatch runs **worktree-isolated**, unattended, converging back
  through sequential merge with **zero data loss** — every conflict seen so far has been
  mechanical (a shared CHANGELOG header, a usage string), never a real logic collision.
- **56 releases** shipped end-to-end (spec → build → test → changelog → version bump → release)
  with the plugin managing its own backlog the entire time.
- **1,116 tests**, **0 dependencies** — the entire engine is Node built-ins only (Node 22+ — pm
  supports the oldest Node LTS line that is not end-of-life), ~12,600 lines
  across a 308-line `scripts/conductor.mjs` entry point and 52 `scripts/lib/*.mjs` modules,
  nothing to `npm install`. The suite itself is split across 46 files so it runs in parallel.
- Caught its own bugs mid-flight, live: a stale-cache silent fallback, an archived-child leak in
  hierarchy planning, a false-positive auto-detour heuristic — each found by using the tool on
  itself, logged as a `DF-` finding, and fixed in the same session it was discovered.

If you're managing more than one epic at a time, resuming work after a context compaction, or
running unattended multi-epic batches — this is the layer that remembers what OpenSpec and
Superpowers can't.

> [!IMPORTANT]
> **0.14.0** — `/pm:feedback` (file a bug/feature request as a GitHub issue directly from a
> session), `github-issues` tracker inward sync (pull open issues in as untriaged epics), and a
> CI workflow gating every PR.
>
> **0.13.0** — Worktree-isolated epic-hierarchy dispatch matures: category-based
> `--preauthorize` shorthand, per-epic review-mode escalation, auto-detected minimal detours
> from commit shape, dependency-aware top-level queue ordering, and a reconciler that writes
> its verdict back durably instead of leaving it in the transcript.
>
> See [CHANGELOG.md](CHANGELOG.md) for the full history.

## From Industry-Frontier Practice

PM's design choices aren't novel in isolation — they're borrowed, deliberately, from patterns
that already work at scale elsewhere and adapted to an agentic coding session:

- **Policy-as-code, not policy-as-prose** — `/pm:gate-guard`'s reconcile-owed check is a
  mechanical `PreToolUse` hook, not a rule an agent might forget to re-read after compaction.
  Same idea as an admission controller: the guard blocks the write, it doesn't just ask nicely.
- **Worktree isolation for parallel execution** — epic-hierarchy dispatch runs each child in
  its own git worktree/branch, merges sequentially, and treats the orchestrator as the sole
  writer of shared state — the same shape as isolating parallel CI jobs so they can't stomp on
  each other's output, applied to parallel *agent* execution instead.
- **An explicit interrupt stack, not implicit memory** — the detour stack (PUSH/POP + a
  mandatory reconcile gate on resume) is the same discipline as saving and restoring context
  around a hardware interrupt: the thing that got interrupted doesn't get to just "remember" —
  it gets re-validated before it resumes.
- **Instruction layer, never integration layer** — the engine never opens a network
  connection or calls an external system itself (the one documented exception is the opt-in
  gate-guard hook). External work — GitHub, Jira, Honcho — is always the interactive agent's
  job; the engine only shapes the instructions it emits. Same separation of concerns as a
  scheduler that never touches the resources it schedules.

## What You Can Learn

- **How to make a detour genuinely resumable** — not "remember to come back to this," but a
  structured stack frame with a reason, a link, and a mandatory reconcile gate that a fresh
  agent can re-run cold.
- **How to run multiple epics unattended without a shared-state race** — worktree isolation +
  sole-writer state transitions, discovered as a real gap during the plugin's own first live
  dogfood run (see the 0.12.0 changelog entry) and fixed the way you'd want any real bug fixed:
  in the open, with a design doc, not silently patched over.
- **How to keep a hard architectural law honest** — "the engine never calls an external
  system" is enforced by review discipline, not a technical sandbox, and the CLAUDE.md
  constraints spell out exactly the one documented exception and why.
- **How to turn a preflight scan into a real safety mechanism** — epic-level autonomy's
  decision rule (pre-authorized → proceed; no backup path → hard stop; destructive-but-
  restorable → warn and log; genuine unknown → stop) is designed to be followed by an agent
  mid-task, not just read once at the start.
- **How doc drift actually gets caught** — not by discipline alone (that already failed twice
  this session), but by treating a mismatch between a dispatch table and its own docs as a
  bug with a filed epic, the same as any other bug.

## Installation

Requirements: Node 22+ — pm supports the oldest Node LTS line that is not end-of-life (already
present via OpenSpec/Superpowers). No `npm install`, no other dependencies — the engine is
zero-dependency by hard rule.

This plugin is distributed via the `cfdude-plugins` marketplace:

```bash
/plugin marketplace add cfdude/cfdude-plugins
/plugin install pm@cfdude-plugins
```

### The Perfect Quartet

PM works completely on its own — install it and `/pm:init` gives you cross-epic priority
ordering, an explicit detour stack, and the reconcile gate, with no other plugin required.

That said, PM was designed to sit **above** three companions, and each one adds something PM
doesn't do itself:

- **[OpenSpec](https://openspec.dev)** — the `openspec` lane's spec-driven proposal workflow
  (`proposal.md` / `design.md` / `tasks.md`). PM tracks the epic; OpenSpec owns *what* gets built
  and its durable spec record. **pm 0.58 and later support OpenSpec 2.x only.** OpenSpec 1.x is not
  supported: pm's emitted instructions name the 2.x skills (`openspec-propose`,
  `openspec-archive-change`, ...; the confirmed invoke form is `/openspec-propose`), which a 1.x install does not have. OpenSpec 2.1.0's npm install
  needs Node 22.20.0 or newer. pm does not run `openspec update`, does not edit OpenSpec's files,
  and does not support OpenSpec stores or a relocated `changes/` root.
- **[Superpowers](https://github.com/obra/superpowers)** — the `superpowers` lane's execution
  discipline (brainstorming, TDD, subagent-driven development, code review). PM tracks *when*
  and *in what order*; Superpowers drives *how well* each epic gets built.
- **[Honcho](https://docs.honcho.dev)** — durable memory that survives outside any single
  repo. PM's detour stack and reconcile gate are the *live working set* for one project; Honcho
  is where a PUSH/POP memory line goes so the relationship between projects — and between
  sessions of the same project — survives a context compaction, a new machine, or a week away.
  Genuinely useful the moment you're juggling more than one repo PM manages.

Install OpenSpec:

```bash
npm install -g @fission-ai/openspec   # Node 22.20.0+; or: brew install openspec
cd your-project
openspec init
```

Install Superpowers (available on the official Anthropic marketplace):

```bash
/plugin marketplace add anthropics/claude-plugins-official
/plugin install superpowers@claude-plugins-official
```

> [!TIP]
> **Honcho** is the one companion that's genuinely out of scope for a quick install block here —
> it's a full memory service, not a Claude Code plugin. Plastic Labs offers both a hosted
> option and self-hosted deployment; start at **[docs.honcho.dev](https://docs.honcho.dev)** for
> current setup instructions, or go straight to the source at
> **[github.com/plastic-labs/honcho](https://github.com/plastic-labs/honcho)**. Not required for
> PM to work — only recommended once you want a project's detour history to outlive that
> project's own context window.

## Quick Start

```bash
cd your-project
/pm:init
```

`/pm:init` scaffolds `.conductor/state.json`, registers any existing OpenSpec proposals and
Superpowers plans as epics, writes the managed rules block into your project's `CLAUDE.md`
(or the equivalent file for a declared non-Claude-Code platform — see Supported Platforms),
and renders `PROJECT.md`. From there:

```bash
/pm:status   # see the current briefing
/pm:next     # decide what to work on
```

## Supported Platforms

The host declares which platform it is via `--platform <claude-code|hermes|codex>` in the hook
command pm authors for that platform (unrecognized values are rejected, not silently defaulted).
The declared platform is recorded in `.conductor/state.json` by `/pm:init` and `write-rules` —
the commands that accept the flag and (re)write the block. The read-only hooks pass it through
without persisting, and `/pm:upgrade` does not read it either (its `0.24.0` migration stamps
`claude-code` on repos that predate the field, rather than adopting a declared value). The
recorded platform shapes two things: the command
form written into the managed rules block (`/pm:status` on Claude Code and Hermes, `/pm-status`
on Codex — Hermes keeps the `pm:` namespace because it silently skips a plugin command that
collides with one of its built-ins, and it ships a built-in `status`), and which file the block
is written to, first-match-wins over that platform's own project-context precedence chain
(`CLAUDE.md` for Claude Code; `HERMES.md` > `AGENTS.md` > `CLAUDE.md` for Hermes; `AGENTS.md` for
Codex, which cannot read `CLAUDE.md` at all).

| Platform | Status | Notes |
|----------|--------|-------|
| Claude Code | ✅ Supported | The only platform PM actually *runs* on today — plugin commands, hooks, and skills all target it directly. |
| Hermes | 🗺️ Rules block only | pm renders a correctly-targeted, correctly-worded rules block (`--platform hermes`) but ships no Hermes commands/hooks yet. Tracked under `hermes-platform-support`. |
| Codex | 🗺️ Rules block only | Same — `--platform codex` writes `AGENTS.md` with the flat `/pm-status` command form, but no Codex prompt files ship yet. Tracked under `codex-platform-support`, which follows `hermes-platform-support`. |
| Gemini CLI | 🗺️ Planned | Not yet scoped — tracked under `remaining-platform-investigation`, which decides what each remaining platform actually needs. |
| Grok Build (xAI) | 🗺️ Planned | Not yet scoped — tracked under `remaining-platform-investigation`. |
| `AGENTS.md`-based platforms (generic) | 🗺️ Planned | Most non-Claude-Code tools use `AGENTS.md` instead of `CLAUDE.md` for project instructions — supporting that format is the shared unlock for all of the above. |

## External Trackers

PM can make a project *aware* that its epics mirror to an external issue tracker, without the
engine ever calling that tracker itself — same instruction-layer law as everything else. Works
generically with any tracker name (`--system` isn't an enum), so **Jira**, **Linear**, and
**GitHub Issues** are all supported today.

### Direction is configuration, not a vendor rule

**⚠️ Behavior change in 0.27.0.** Direction used to be inferred from the vendor —
`github-issues` was hardcoded inward-only and every other system got the outward mirror. It is
now an explicit `direction` on the tracker entry, and that recorded value is what every emitter
reads:

| `direction` | The rules block and the brief tell the agent to… |
|-------------|--------------------------------------------------|
| `inward` | list open items in the tracker's scope and register the new ones with `add-epic --status untriaged` (deduped by `externalUrl`), using the deterministic `--id` the emitted recipe supplies |
| `outward` | create a tracker issue for any local epic lacking `externalId`, then keep its status transitioning in step with the linked issue |
| `both` | do both |

**A NEW primary tracker registered without `--direction` now defaults to `inward`, whatever the
vendor.** This is a deliberate reversal: `set-tracker --system jira --project JOB` produced the
outward mirror in 0.26.0 and produces the inward pull in 0.27.0. Outward creation of issues in
someone else's tracker is the consequential default and has to be chosen, not inherited. The
one-line remedy, if outward is what you want:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" set-tracker --system jira --direction outward
```

**Existing repos are unaffected.** `/pm:upgrade` stamps each tracker with the direction it
already behaves with — `github-issues` primary → `inward`, any other primary → `outward`, every
secondary → `inward` — and an explicitly set value is never overwritten, so a second upgrade is a
no-op. A secondary tracker is pinned to `inward`; any other value is rejected, because a secondary
is pull-plus-writeback by definition and has never created anything outward.

Direction alone does not turn a section on: an inward section is emitted only when the tracker
also names **what to read**. A `github-issues` tracker with no `repo` still emits neither section,
because pm may not emit a command line with an unfilled placeholder.

Real shape, from a project actually running this in production:

```jsonc
"tracker": {
  "system": "jira",
  "instance": "your-jira-instance",
  "projectKey": "JOB",
  "mechanism": "mcp",
  "statusIntent": {
    "untriaged": "backlog",
    "queued": "todo",
    "active": "in-progress",
    "paused": "todo",
    "planned": "backlog",
    "archived": "done"
  }
}
```

`statusIntent` maps PM's lifecycle to a *semantic* target, never a literal workflow-transition
name — the interactive agent resolves the actual transition. An epic mirrored to that tracker
looks like:

```jsonc
{
  "id": "job-504",
  "title": "[JOB-504] Investigation: matching pipeline audit",
  "status": "archived",
  "lane": "external",
  "externalId": "JOB-504",
  "externalUrl": "https://your-instance.atlassian.net/browse/JOB-504"
}
```

Configure with `/pm:tracker` — it detects signals in your project, confirms with you, and
calls `set-tracker`. The briefing's `TRACKER SYNC` line only ever lists honestly-computable
drift (an active-work epic missing `externalId`); it never fabricates transition state the
engine can't actually see.

**Primary + secondary trackers:** a repo has exactly one **primary** tracker (everything above)
plus, optionally, one or more **secondary** trackers — for when your real dev tracker is Jira but
you also want to watch a GitHub repo for inbound issues, e.g. from outside contributors, or from
another internal repo publishing cross-project notifications (a service filing a GitHub issue in
a downstream repo to flag a breaking change). A secondary tracker gets inward pull (deduped by
`externalUrl`, which is globally unique, rather than bare `externalId`, which only has to be
unique within one tracker/repo — two secondary trackers can each have an issue numbered `#42`
without colliding) plus **completion status writeback**: when an epic sourced from a secondary
tracker reaches `archived`, the agent closes the linked issue there too. It never gets
outward-created issues — that stays exclusive to the primary tracker.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" set-tracker --system jira --project JOB
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" set-tracker --role secondary \
  --system github-issues --repo acme/market-intelligence
```

See `commands/tracker.md` for the full `--role`/`--remove` contract.

**The inward recipe runs as written, for every role and system.** The primary and every secondary
share one listing step — for `github-issues`, `gh issue list … --limit 1000 --json
number,title,url,updatedAt,labels` (`gh` stops at 30 without `--limit`) with a **truncation stop**:
a list that reached its bound may be truncated, so raise `--limit` and never run the closed-item
step on it. Every secondary carries the watermark step the primary has. A system whose keys are not
numbers derives its id from `<issue-key-slug>` (`ABC-123` → `jira-abc-abc-123`); the old
`jira-abc-<issue-number>` line was refused. Item values are third-party text, so the recipe says to
fill `<issue-title>`, `<issue-url>` and `<issue-key>` as ONE single-quoted word (`'` written as
`'\''`, never double quotes) and emits them attached — `--title=<issue-title>`,
`--external-url=<issue-url>`, `suggest-lane --ask=<issue-title>` — so a title like `--help` or
``it's "done" $(touch pwned)`` reaches the engine as a title and runs nothing.

**`set-tracker` refuses a `github-issues` `--repo` that is not `owner/name` or GitHub Enterprise
`HOST/owner/name`**, for both roles, before writing anything — except `--role secondary … --remove`,
which matches the recorded value exactly so a legacy malformed secondary stays removable; the primary
gets no such exemption. A legacy repo failing the shape still loads, receives no `gh` line, and is
named by `integrity`'s `tracker-repo-not-a-github-repository` with the re-record. **Switching a
primary's vendor** drops the old `repo`/`projectKey`/`instance` the call does not re-give, printing
each, and keeps the direction the repo was getting — a legacy github-issues primary switched to
jira no longer silently turns on outward issue creation.

**Resyncing after completion:** where at least one configured tracker has an **emittable inward
procedure** — direction includes `inward` *and* it names a scope to read — the rules block
instructs the agent to re-sync (`/pm:sync`) right after closing/transitioning a linked issue as
part of completing an epic. The phrasing stays tracker-count-agnostic regardless of how many are
configured. The SessionStart brief nudges toward `/pm:sync` on the same condition; it is a
non-blocking reminder, never an automatic sync.

> **Changed in 0.27.0.** Both of those used to fire more widely: the reminder appeared in every
> rules block with a tracker (citing "the writeback steps above" that the same block never
> emitted), and the brief's nudge appeared whenever any tracker existed. An outward-only repo now
> gets neither. If you are diffing 0.27.0's emitted output against 0.26.0's, these are two of
> exactly three expected differences — the third is progress rendering `· N lifecycle`. Treat a
> fourth as a regression.

**Freshness and the refresh gate:** a tracker-linked epic carries `externalUpdatedAt`, the
**tracker's own** updated timestamp as of the last time the agent actually read that item. Before
an epic becomes the active piece of work its source of truth is re-read, and the obligation is
cleared by `record-tracker-refresh`. The gate keys on **provenance** — does this epic have an
external origin — never on direction: an issue filed by a third party and an epic born from a
local spec have different sources of truth in the same repo on the same day.

The brief's freshness line — `⚠ N tracker-linked epic(s) never re-read since mirroring` — counts
only epics that can still become work: every `archived` epic is excluded, because the **archive
disposition discharges the refresh obligation outright**, whatever the outcome. There is no
terminal watermark to record. The closed half stays the agent's: the engine cannot know a tracker
item is closed without integration it must never do, so the inward-sync step that already reads
the open list is what proposes a disposition for an epic whose item is no longer open — and that
disposition is what clears the count. Measured on this repository when the old behavior was filed
as a bug: 59 counted, 29 of them already ended or closed, and `/pm:sync` — the action the line
names — could not clear those 29, because an epic that ended has no open item to read.

The line's remedy clears every epic it counts: re-read each and record
`record-tracker-refresh <id> --verdict unchanged|material-change --external-updated-at <iso>`,
which `/pm:sync` does for the items it lists — an epic linked through an outward-only primary is
listed by no inward step. The outward "record its key" line carries `--external-updated-at <iso>`,
so an outward-created link starts with a watermark. With any secondary tracker configured, the
mirror line says only what the record shows: `✓ every active epic carries an external link (this
record cannot tell which tracker holds it)`.

## Commands

> **BREAKING (unreleased): every engine verb refuses what it does not read.** An undeclared flag,
> an unquoted multi-word value, `remove-epic <id> --cascade true`<!-- pm:refused extra-positional --> and a `--flag=value` on a
> valueless flag now exit 1 having written nothing, and a `--help` anywhere outside a flag's value
> prints help instead of performing the write. See "What a command line may carry" below.

<details>
<summary><code>/pm:init</code> — Initialize the PM conductor in this repo</summary>

Scaffolds `.conductor/state.json`, registers any existing OpenSpec proposals and Superpowers
plans as epics, writes the managed rules block into `CLAUDE.md` (or the file the declared
`--platform` actually reads — see Supported Platforms), and renders `PROJECT.md`.
Safe to run once per repo; re-running is a no-op if already initialized. A valueless or unknown
`--platform` is refused before anything is created — it used to create `.conductor/state.json`
first and then exit 1, ending pm's dormancy in a repo whose init had failed.

For an OpenSpec-lane epic the emitted rules (under "Re-read the source before an epic becomes the work") direct the agent to confirm planning is complete before applying: every artifact the project's OpenSpec schema requires exists and they agree. It states the obligation and names no OpenSpec command; `/pm:upgrade` refreshes the block.

The rules block carries a **gate procedure of nine numbered, required task items** — the call-site
completeness sweep (which since 0.40.0 also obliges the INVERSE of every operation the change
adds), commit-based verification, the lifecycle-marker declaration, commit attribution, the
release-scope cross-spec review, ending work by recording a disposition, routing what the work
taught you, and proving every guard the change adds can fail (a mutation pass saved as
`mutation-evidence.txt`, with RED notes written task-relative), and an always-on floor: stop at the second failure of the same kind and escalate, whatever the spend settings. They are numbered items rather than prose bullets on purpose: measured across an audit
of 8 repositories, a rule carried by a mandatory task section reached **14/14** adoption in
subsequent changes, and the same rule as a prose bullet reached **3/15**.

</details>

<details>
<summary><code>/pm:status</code> — Show the current conductor briefing</summary>

The active epic (with lane), the detour stack, the top-priority epics next up, and per-lane
counts. Re-renders `PROJECT.md` from `.conductor/state.json` first. Also surfaces, when present:
**ungated archives** (archived with no Gate 2 review from anyone — a standing condition, not an
episode, so every session sees it until a real verdict supersedes it), **handoffs** from both
ends, and each release's `N epics, M deferred`.

**No value the engine did not write can start a line.** Titles, reasons, notes, story titles,
session names, tracker titles pulled in by an inward sync, workspace file names, the project
directory's path — each is stored as written and rendered with its control characters (C0, DEL,
C1, U+2028, U+2029) escaped, on PROJECT.md, the brief, the managed rules block, every hook's
output, `integrity`, `release show` and every refusal; JSON on stdout escapes DEL, C1 and
U+2028/U+2029 as well. A `PROJECT.md` table cell additionally escapes `\` and `|`, so a value can
neither add nor split a cell. Before this, a detour reason holding a newline forged a `NOW:` line in
the brief, and a story title forged a runnable archive invocation inside an archive refusal.

**Progress excludes lifecycle bookkeeping.** A task that is bookkeeping about the change's own
lifecycle — above all the task that archives the change itself, which cannot be ticked before the
thing that ticks it — carries the literal marker `<!-- pm:lifecycle -->` on its own task line.
The engine infers this from nothing else: not the wording, not the commands the text names, not
the position in the file. Marked tasks render as `· N lifecycle` alongside the count (and
`0/0 · N lifecycle` where every task is excluded), and no longer count as outstanding work at
archive time. Mark it when the task source is authored **or amended** — a source written before
0.27.0 gets the marker the first time you touch it.

> **`openspec validate --archived` collides with the marker.**
> Do NOT wire it into a pm-managed repo.
> The marker is pm's alone: that lint counts raw checkboxes, knows nothing about the
> marker, and therefore **fails every correctly archived pm change** — reporting `1 incomplete
> task` against the same file pm reports complete with `· N lifecycle`. Its own help text offers
> it for pre-commit linting, and nothing clears the failure: ticking the archive task would be a
> false record, and dropping the marker would break pm's archive gate. Ignoring a marked line
> upstream is the clean fix and it is not pm's to make. Tracked as
> [#154](https://github.com/cfdude/pm/issues/154).

</details>

<details>
<summary><code>/pm:next</code> — Decide what to work on next</summary>

Resumes the top of the detour stack if non-empty; otherwise picks the highest-priority
`queued` epic (P0→P3), skipping anything starved on an unresolved `depends-on` link and
naming the blocker when it does.

Reads `## Dependency warnings` first. A blocker does not have to be in the queue to be
named: an epic's **effective priority** is the best of its own and every epic that
transitively `depends-on` it, so a `planned` P2 that a `queued` P1 needs renders `P2 → P1`
and is called out by name. Computed, never stored — the merit priority stays legible, and
deprioritising the dependent drops the lift with it. An epic waiting on something outside the
queue is reported as unworkable rather than offered, which forces the decision (*pull the
dependency forward, or descope the epic waiting on it*) that otherwise just stalls.

</details>

<details>
<summary><code>/pm:detour [what came up]</code> — Handle a mid-build interruption</summary>

Classifies the interruption as minimal or substantial before doing anything else.

| Flag | Behavior |
|------|----------|
| `--minimal "<what you fixed>"` | Fast-path: calls `log-detour` to append to `.conductor/detours.log` and resume. No proposal, no stack entry. (A wrong automatic row the commit hook wrote is corrected with `retract-detour <sha> --reason "<why>"`.) |
| _(none)_ | Substantial: register a new epic in the appropriate lane for the detour, then PUSH the current one onto the detour stack with `push-detour`. |

**`push-detour` and `pop-detour` are verbs, not hand-edits.** Until 0.35.0 the substantial
detour's PUSH and POP were a documented hand-edit of `.conductor/state.json` — the state of
record's most consequential transition performed by the one mechanism the rules block tells
every agent never to use, with none of the engine's guarantees applied to it.

```bash
push-detour <parent-epic-id> --detour <detour-epic-id> --reason "<why>" (--reconcile | --no-reconcile)
pop-detour [<paused-epic-id>]
drop-detour <paused-epic-id> --reason "<why>"
```

`push-detour` validates that both epics exist and neither has ended, requires a non-empty reason,
writes the frame with `reconcileOnResume`, records both protocol links (detour
`resolves-blocker-for` parent; parent `may-invalidate` detour), activates the detour, and emits
the Honcho line — all in ONE guarded write, so it inherits the write-conflict guard and the
read-back verification. **Exactly one of `--reconcile` / `--no-reconcile` is required and there
is no default**: whether the detour can invalidate the paused epic's plan is a judgment, and a
default would make an absent decision look like a considered one. The choice is recorded on the
parent's `may-invalidate` link as `reconcileOnResume` — only `--reconcile` writes `true`, and a
link supplied by hand is written `false` — so the obligation is owed per detour. A `--no-reconcile`
push never cancels an earlier obligation (`reconcileNeeded` is ORed), and pushing `--reconcile` to
a detour already answered re-arms it, moving the earlier verdict to `superseded`.

`pop-detour` removes the top frame, resumes the epic, and writes `reconcileNeeded` in the *same*
write. The optional epic id is an assertion, not a selector: the stack is LIFO, so naming an epic
that is not on top is refused. While the resumed epic owes ANY reconcile it prints the RECONCILE
GATE naming every detour owed, and emits no POP Honcho line, because "reconciled vs X" is not true
until the verdict exists.

`drop-detour` is the inverse `push-detour` never shipped, for the case the pop cannot serve: the
paused epic is **not coming back**. It selects the frame naming that epic **wherever it sits in the
stack** (a buried jam is the case with no other exit), never resumes the epic, never moves the
active pointer, never changes its status, and **accepts an epic that is already archived** —
because that is the state an existing jam is already in, and the state the archive-drift heal can
still produce. It requires a non-empty reason, and it **ends** the reconcile obligation the push
armed rather than answering it: no verdict is written, and the `may-invalidate` link is *disarmed
and kept*, carrying the drop and its reason, so the record distinguishes *dropped* from
*reconciled*. The interactive archive verb now refuses an epic a live frame still pauses and names
this verb as the remedy — the two are one fix and neither ships alone.

**The obligation cannot be erased by an ordinary verb.** `clear-active`, `set-active <other>`
and archive-then-unarchive all leave it owed — moving the active pointer off an owing epic warns —
and `update-epic <epic> --clear-links` and `remove-epic <detour>` are refused while it stands. The
render heal clears it only where nothing could answer it (no frame, no armed or pre-0.44.0
`may-invalidate` link), and says so on stderr.

`retract-detour <sha> --reason "<why>"` is the inverse of the commit hook's automatic logging. It
appends one `RETRACTED` row covering every `AUTO-DETOUR` and `DETOUR-COMMIT` row of that commit,
removes nothing, and re-renders `PROJECT.md` without them — `detours.log` is git-ignored while
`PROJECT.md` is tracked, so hand-removing a line left the false row in what got committed. `<sha>` is
a hexadecimal commit sha, not a ref (`HEAD` is refused); one whose commit was pruned must be at
least 7 characters and match one commit's rows. It refuses, naming why and writing nothing, for no
matching row, a `MINIMAL`-only row (without `--minimal`), an already-retracted commit, a missing or empty
reason, and a detached tree. No un-retract: re-declare with `log-detour`.

`log-detour --sha <sha> "<what you fixed>"` records the declaration against that commit instead of HEAD
(refused, writing nothing, when the sha names no commit here). Without it the row is keyed to HEAD, and
when HEAD already carries a visible MINIMAL row the command says so after writing and names the repair:
a commit blocked by a format hook leaves HEAD on the previous commit, so a `log-detour` run in the same
shell step records against the wrong one. The inverse for a MINIMAL row is `retract-detour <sha> --minimal
"<exact description>" --reason "<why>"`: it appends a `RETRACTED-MINIMAL` row naming that one row's
timestamp, hides only that row from `PROJECT.md`, keeps it in `.conductor/detours.log`, and leaves the
commit's `AUTO-DETOUR` and `DETOUR-COMMIT` rows alone. An engine older than this one shows the
`RETRACTED-MINIMAL` row itself in `PROJECT.md`.

`honcho-memory <push\|pop> <epicId> "<reason>"` formats the exact ready-to-copy Honcho memory
line for a PUSH/POP and appends a timestamped copy to `.conductor/honcho-memories.log` — the
engine only formats and logs the string, it never calls Honcho itself. The detour verbs call it
for you; it remains available for a pivot recorded after the fact, and for the POP line after a
reconcile verdict.

</details>

<details>
<summary><code>/pm:resume</code> — Resume a paused epic after a detour</summary>

Pops the detour stack and runs the mandatory **reconcile gate**: a fresh-context `reconciler`
agent re-validates the paused epic against what the detour actually shipped, then writes its
verdict back durably via `record-reconcile` (not just into the conversation transcript):

```bash
record-reconcile <paused-id> --detour <detour-id> --verdict valid|invalidated --amendments none
record-reconcile <paused-id> --detour <detour-id> --verdict invalidated --amendment "<one>" --amendment "<two>"
```

`--amendments none` (the reconciler's `AMENDMENTS: none`) records no amendments; each repeatable
`--amendment` is one amendment kept verbatim; the two together are refused. The verdict is accepted
only against a detour the epic was paused for with `--reconcile`, after that detour's frame is
popped — the epic itself, an unrelated epic and a `--no-reconcile` detour are refused, naming what
is owed, and the verb never creates a link. `reconcileNeeded` clears only when no armed detour is
left unanswered; recording again against the same detour moves the earlier verdict to
`superseded`. A link written before 0.44.0 refuses every verdict on its epic until `/pm:upgrade`
stamps it. Work that will not resume ends the obligation honestly with `--verdict invalidated
--amendment "abandoned: <why>"`.

</details>

<details>
<summary><code>record-tracker-refresh &lt;epicId&gt; --verdict unchanged|material-change --external-updated-at &lt;iso&gt; [--summary "&lt;what&gt;"]</code> — Record a tracker-refresh verdict</summary>

Before an epic becomes the active piece of work, its source of truth gets re-read. For an epic
linked to an external item that means the item itself (body, comments, labels, state); this verb
records what you found. Both arguments are required, so a verdict can never be recorded without
advancing the epic's `externalUpdatedAt` watermark — `<iso>` is the **tracker's own** updated
timestamp, never a local clock reading. Recording clears the epic's outstanding refresh
obligation. An epic with no `externalId` is refused by name: it re-reads its LOCAL source (plan
document, or OpenSpec proposal plus tasks), and nothing about that is recorded in state.

</details>

<details>
<summary><code>record-gate-review &lt;epicId&gt; --gate 1|2 --verdict pass|fail [--artifact &lt;path&gt;]... [--base-sha &lt;sha&gt; --head-sha &lt;sha&gt;] [--reviewer "&lt;who&gt;"]</code> — Record an OpenSpec gate review</summary>

Writes a fresh-context reviewer's verdict durably onto any epic — the archive gate remains `openspec`-lane only
(`gateReview.gate1`/`gate2`). `update-epic --status archived` **rejects** the transition for any
`openspec`-lane epic that doesn't already have a recorded `gateReview.gate2.verdict === "pass"` —
Gate 2 (implementation review, before docs) is mechanically required to archive, not just
narrated. Scoped strictly to the `openspec` lane; `superpowers`/`claude-code`/`decision`/`external`
epics are completely unaffected.

**The gate reads the record the call writes.** It runs after every field write in the same
`update-epic` invocation, so `--lane openspec --status archived …` on a `claude-code` epic with no
Gate 2 is refused, as are an `--attribute-commit` the verdict does not cover, an `--add-story` and
a `--withdraw-commit` in the archiving call. `--story <n> --done --status archived …` on the last
outstanding story is accepted. A refused call announces no cleared field. **An update to an
archived `delivered` epic that does not archive may not break a Gate 2 or handoff obligation its
archive met** (for example `--lane openspec` with no Gate 2). The comparison is per obligation, and
one that already failed is no ground for refusal. The refusal writes nothing and prints one
runnable `update-epic` invocation that records the disposition the change implies and goes through
the full gate. **Each broken obligation's remedy is printed first**, and the invocation keeps
offering `delivered`: a broken Gate 2 names the re-record with its sha range; an attribution
withdrawn by an amend names two lines in a load-bearing order — re-record Gate 2 over the replacing
commit, THEN `--attribute-commit` it (attributing first is refused); a checkbox source's open tasks
put `--carried-to <epicId> --reason "<which tasks moved>"` on the invocation itself, a handoff that
goes only with `delivered`. See `commands/epic.md`.

**Every gate remedy the engine prints carries its gate's evidence** — `--base-sha`/`--head-sha` for
Gate 2, `--artifact` for Gate 1 — rendered from one declaration, so an archive refusal, `integrity`,
the brief and `update-epic` cannot print a pass form the engine then refuses. An epic id inside any
printed command is shell-quoted when it falls outside the id format (a legacy `My Plan`) — release
ids included — while a legacy epic or release id holding a control character gets no command at
all, only `<kind> '<escaped id>' holds a control character; no verb can rename it`, because no
one-line command can name it. A
permanent suite test extracts every invocation pm emits or ships, checks it against the engine's
argv surface, and executes every engine-printed remedy against a fixture reproducing its finding,
asserting the finding is gone.

**A withdrawn Gate 2 is withdrawn, never absent.** `--withdraw-gate-review 2` moves the verdict out,
so the obligation reappears exactly as for a gate never recorded — a withdrawal discharges nothing —
but every surface says what happened: the archive gate and the regression refusal state that Gate 2
was withdrawn and quote the reason, JSON-quoted with control characters escaped, and PROJECT.md and
the brief render the cell `withdrawn — <reason>` and keep an epic whose every gate is withdrawn in
their gate tables. Recording a real verdict ends the state.

**The verdict carries its evidence as data.** `--base-sha`/`--head-sha` record the range that was
actually reviewed and `--reviewer` records who reviewed it, so a verdict can be checked and can go
**stale**: if the epic later attributes commits the recorded head does not reach, the archive is
refused by name until the range is re-reviewed or the attribution is corrected. Before 0.27.0 a
review of `a..b` on an epic that then shipped `b..c` was byte-identical to one that covered
everything.

**Both bounds are resolved when recorded** and stored as full object names: `--head-sha HEAD`
records the commit HEAD was then, and a bound that is not a commit in this clone (`root`, a range
from a clone without the `presquash/*` tags) refuses the call with nothing written — record Gate 2
from the authoring clone before a squash-merge. **Fresh means the head reaches EVERY attributed
commit**, not only the last: an ancestor attributed after an uncovered descendant, a head on an
unrelated branch, and a legacy stored value that is not a hexadecimal commit name (`HEAD`) all read
`⚠ stale` and refuse a `delivered` archive. A hexadecimal value this clone does not hold reads
`unverifiable`.

**Which evidence a `pass` requires depends on the gate.** Gate 2 is the implementation review and
requires the sha pair. Gate 1 is the **spec** review and runs before the `openspec-apply-change` skill, so there is no
implementation range in existence when its verdict is truthful — it requires `--artifact <path>`
(repeatable), the proposal, design, specs and tasks the reviewer actually read. Demanding a range
there produced a required field satisfiable only with a value of the wrong kind, and the artifact
commits typed into it read as an implementation range to every consumer that treats the field as
one. The sha pair is still accepted on Gate 1 (every prior invocation and every recorded verdict
keeps working); a Gate 1 pass carrying a range and no artifacts says so on stderr. A Gate 1 `fail` needs
neither; a Gate 2 `fail` requires `--base-sha` and `--head-sha`. `--gate 1 --artifact` also stores a sha-256 per readable artifact as `artifactDigests`: amending a reviewed artifact reads `⚠ stale` on `/pm:status` and the brief, and an unreadable one reads `⚠ unverifiable`. A live change's `tasks.md` stays in the list but is never digested, because the `openspec-apply-change` skill ticks it constantly; a verdict recorded before this carries no digests and renders as before, and the archive move never reads as staleness.

An archive that reached `archived` without any review at all now records **`verdict: "ungated"`**
instead of nothing. That is a standing condition, reported by the brief and by `integrity` until a
real passing verdict supersedes it — not an episode that a single session's briefing consumes.
The archive-drift heal never stamps `ungated` over a **withdrawn** Gate 2 — that would relabel a
review taken back as one that never happened. Such an epic is reported as the same standing
condition's withdrawn kind, under its own heading and its own `integrity` check, quoting the reason.

</details>

<details>
<summary><code>record-cross-spec-review &lt;releaseId&gt; --verdict pass|fail [--reviewer "&lt;who&gt;"]</code> — Record the release-scope cross-spec review</summary>

Gate 1 and Gate 2 each take **one change** as their unit, so nothing above them asked whether a
release's specs **agree with each other**. `/pm:cross-spec-review` runs that review — the six
questions (contradiction, double ownership, unmeetable requirements, gaps, vocabulary forks,
shared chokepoints), with BLOCKS/POLISH adjudication — and this verb records its verdict on the
release.

**The engine derives the evidence.** It enumerates the release's spec set from disk across its
member changes and stores a SHA-256 per file it read; an agent never supplies the list, because a
list typed by the party being reviewed goes stale in exactly the way this gate exists to catch. A
spec **added** to the release afterwards, or a reviewed spec **amended**, marks the verdict
`⚠ stale` on `PROJECT.md` and the session brief; a spec the engine cannot read reads
`⚠ unverifiable` and a `pass` is refused rather than recorded against absent evidence. The record
is keyed change-relative, so the `openspec-archive-change` skill's move never reads as staleness, and re-recording
supersedes the prior verdict while keeping it readable.

The gate applies at **two or more spec files counted flat** across the release, so one change
carrying six specs qualifies exactly as six changes carrying one each do; below that the verb
refuses, because Gate 1 covers a single spec completely. A multi-spec release with **no** verdict
renders `⚠ no cross-spec review (N specs)` — silence and "reviewed and clean" must not look the
same.

*Measured on this plugin's own 0.27.0:* six specs that had each passed `openspec validate
--strict` and would each have passed Gate 1 alone returned **5 Critical and 10 Important** when
reviewed as a set.

</details>

<details>
<summary><code>/pm:sync</code> — Register new proposals and plans</summary>

Picks up any new OpenSpec proposals or Superpowers plans not yet tracked as epics, and
reconciles the archived changes directory (where the `openspec-archive-change` skill moves a change; by default `openspec/changes/archive/`) — an archived change the conductor never knew about is
registered as an epic already in `archived` status. That backfill is announced once and marked by
`archiveBackfilledAt`, never a silent side effect. A change directory, plan file or archive
directory whose name is not an id `add-epic` would accept (`^[a-z0-9][a-z0-9._-]*$` — so `x|y`,
`.hidden` or `MASTER-plan.md`) is **skipped and named on stderr on every run**, and the final line
counts the skips; rename it to register it (an uppercase plan is given a runnable `add-epic --id
<lowercased> --plan …` instead). An archive directory dated before a live epic was registered
never ends that epic or clears its active pointer, and `sync` names it; an already-archived epic
still finds its archive by name. Where a tracker's `direction` includes `inward`
**and** it names a scope to read, `/pm:sync` also pulls open items in as untriaged epics,
deduplicated by `externalUrl` (globally unique) rather than bare `externalId`. The engine
enforces the same rule on every writer — `add-epic`, `update-epic` (setting `--external-url` or
`--external-id`) and `add-many` each refuse a tracker item another epic (archived included) already holds, naming it;
`update-epic <holder> --clear external-url` frees it. The URL is compared **exactly**, after trimming surrounding
whitespace: a trailing `/`, a different host case or a query string make a different URL, so
mirror the item's canonical URL as the tracker reports it.

`sync --dry-run` prints what a real run would register (changes, plans, archived changes), flip and heal, and writes nothing, the `archiveBackfilledAt` marker included. `sync --only <id>` (repeatable) limits registration to the named change, plan or archived-change ids; an id that matches nothing is refused before anything is written, and a selective run leaves the backfill marker unstamped. The two combine.

A **plan file is matched to its epic by association, not by filename**. Plan filenames carry a
date prefix and epic ids do not, so a filename match fired only by luck and every other epic's
plan came back as a fresh untriaged epic on every sync, forever. `/pm:sync` now skips a plan some
epic's `planPath` claims — whatever that epic's id, lane or status, so a shipped plan stops being
re-offered without inferring completion from anything — and where a plan matches an existing epic
id minus its date prefix, it registers nothing and prints both exits (associate it, or register
it as distinct work). `remove-epic` leaves a `syncIgnore` tombstone so a removal survives the next
sync; attaching that plan to an epic clears it. Attach the plan
(`/pm:epic update <id> --plan <path>`) and the association does the rest. `specPath` (`--spec`)
is the same family one artifact over — the design document an epic came from — and a removal
tombstones it identically, naming `--spec` in the un-ignore instruction.

</details>

<details>
<summary><code>/pm:epic</code> — Register or manage an epic directly</summary>

| Subcommand | Does |
|------------|------|
| `add --id X --title "…" --lane L --priority P [--status S] [--parent ID] [--external-id KEY] [--add-story "<milestone>" …]` | Register any epic in any lane; optionally nest under a parent or link a tracker issue. `--add-story` is **repeatable**, so a plan's milestones land in the same write as the epic instead of one `update-epic` call at a time afterwards. |
| `add-many --from <path\|->` | Atomically bulk-create a parent + children from a JSON batch. Each entry may carry a `stories` array — plain titles, or `{"title": "…", "done": true}` — validated in the same up-front pass, so a blank title refuses the whole batch. The document may hold only `parent` and `epics`; `links` take the `--link` grammar or `{type, epic, reason}` objects and must name an epic in the record or the batch — anything else refuses the batch by name. |
| `update-epic <id> [--title …] [--status …] [--lane …] [--priority …] [--parent …] [--plan …] [--spec …] [--link …] [--clear-links] [--clear <field>] [--spec-deltas-waived "<why>"] [--gate1-waived "<why>"] [--description "…"] [--notes "…"] [--external-id …] [--external-url …] [--external-updated-at <iso>] [--review-mode …] [--verbosity …] [--model <role>=<model>[:<effort>]] [--clear-model <role>] [--add-story "<title>"] [--story <n> --done\|--wont-do "<reason>"]` | Write-back path — title corrections, status/lane/priority changes, links, free-text annotation, tracker linkage, per-epic execution-profile values (`--review-mode`, `--model`, `--verbosity`; an epic may raise or lower the lane's and repo's), inline story mutation (see below). `--link` **appends** (a repeat of an already-recorded type+target updates that entry's reason in place); `--clear <field>` is the generic unset for any field whose absence is legal, repeatable, naming the FLAG (`--clear plan`, not `planPath`) — including `--clear created-at`, which returns a wrong recovered registration date to UNKNOWN so `recover-created-at` can derive it again from git history (there is deliberately no setting form for it — the date is evidence-derived, never asserted — and `touchedAt` is engine-stamped and deliberately not clearable) — the refusal enumerates the clearable set live, and a set-only field is refused with the registry's own reason. `--spec-deltas-waived "<why>"` takes a delivered change archived without applying its specs out of the spec-deltas report (the reason is the value, so it cannot be blank; refused unless the epic is a delivered openspec-lane epic whose change is archived), and the briefing prints `SPEC DELTAS WAIVED (N)`; inverse `--clear spec-deltas-waived`. `--plan` / `--spec` refuse a trailing-slash value or a directory (also on `add-epic` and `add-many`), and `--no-deferrals` together with `--deferral` or `--declined-deferral` is refused with nothing written. A `--plan` / `--spec` naming a file inside a change's directory (or its archived directory; by default `openspec/changes/[archive/]<name>/`) claims that change for `integrity` and `sync`. |
| `update-epic <id> --story <n> --correct-disposition "<why>" [--done\|--wont-do "<reason>"]` | Reopens a story whose `--done` or `--wont-do` was recorded against the wrong index (gh#176). `--story <n>` is **1-indexed** (`--help` says so: `n, 1-indexed (NOT the 0-indexed stories[] position in state.json)`), and a successful `--story` write echoes the story it landed on. The original disposition is kept under `stories[n-1].corrections[]`; add `--done` or `--wont-do` to apply the right mutation in the same call. The replacement guard is unchanged and its refusal names this path. |
| `update-epic <id> --status active --gate1-waived "<why>"` | An openspec-lane epic whose change directory (`changeRoot`; by default `openspec/changes/<id>/`) exists can no longer be made active (`set-active`, `update-epic --status active`, or `add-epic` / `add-many` creating at `active`) while its Gate 1 is absent, failed or withdrawn; the refusal names `record-gate-review <id> --gate 1 …` and this waiver (reason required, openspec-lane only; inverse `--clear gate1-waived`). A change is found by id or by the directory its `--plan` / `--spec` points into, and an epic with no change on disk yet, one already active, or one with a stale-but-passing Gate 1 is not refused. `push-detour` / `pop-detour` warn instead of refusing. |
| `update-epic <id> --attribute-commit <sha>` | Record a commit as this epic's work. Repeatable, append-only, in landing order. Resolved at write time and stored as the full object name (`HEAD` or a tag records the commit it names now); a value that is not a commit in this clone is refused with nothing written. The engine infers attribution from **nothing** — not the files a commit touches, not an epic id in a message — so an unattributed commit is one the epic's Gate 2 cannot be checked against. **Do not attribute the commit that moves the change's directory (`changeRoot` from `openspec status --change <id> --json`) into its archive**: it lands after the reviewed range by construction and makes the epic's own Gate 2 stale at the instant the archive gate reads it. A repeat is a no-op (exit 0, said on stderr); if an attribution turns a passing Gate 2 stale the engine says so and names re-recording Gate 2 or `--withdraw-commit`. |
| `update-epic <id> --withdraw-commit <sha> --withdrawal-reason "<why>"` | **Withdraw an attribution** when the commit it named is gone — a `git reset` is a normal operation, and attributing at the moment of each commit means an attribution can outlive its commit through no error of process. Refuses a sha the epic never attributed, and refuses a missing reason. Matched by commit identity where the value resolves (a full sha withdraws a legacy short entry of the same commit), and by exact spelling otherwise, so a legacy value that no longer resolves stays withdrawable. The array stays append-only, so the withdrawal is **recorded** in a sibling `withdrawnCommits` field rather than erased. |
| `update-epic <id> --withdraw-gate-review <1\|2> --withdrawal-reason "<why>"` | **Withdraw a recorded gate verdict** that does not belong on this epic — re-recording can replace a verdict, but only this says it was never this epic's. Repeatable, so both gates go in one call under the one reason. The whole entry, `superseded` included, moves into `withdrawnGateReviews` — recorded, never erased — and re-recording is the way back. Refused without a reason, for a gate other than 1 or 2, for the same gate twice, where no verdict is stored, and against an `ungated` stamp (cleared by recording a real verdict); `--withdrawal-reason` alone is refused too. It is a field write the archive gate decides on: a Gate 2 withdrawal in a `delivered` archive call, or on an archived `delivered` epic whose Gate 2 was met, is refused and prints the one call that withdraws AND records the right disposition. |
| `update-epic <id> --status archived --outcome delivered\|killed\|superseded\|abandoned\|declined\|unreconstructable --reason "<why>" --no-deferrals` | **How work ends** — a terminal disposition with its reason, never deletion. Every outcome except `delivered` requires the reason. The deferral assertion is required in the *same* invocation: swap `--no-deferrals` for `--deferral "<epicId>:<section>"` where work is now held by a registered epic, or `--declined-deferral "<what>::<why not>"` where you are deliberately not doing it — `::` separates the halves explicitly, because both are free text and a single colon inside `<what>` used to truncate it silently. A single colon still works where the value carries only one; two or more with no `::` are refused rather than guessed. Add `--carried-to <epicId> --reason "<which tasks moved>"` to hand off unfinished work. |
| `remove-epic <id> [--cascade]` | Hard-delete; blocked by default if it has children (`--cascade` removes descendants too). Strips dangling links elsewhere. |
| `reorder <id> <id> …` | **Manual rank** — place the epics of ONE priority band, top to bottom, in the order given. Ranks are rewritten dense `1..N` on every call, and this is the only thing that writes `rank`. Takes the whole band and refuses a partial one, so the numbering stays contiguous by construction; unranked epics sort after every ranked one. Rank is the LAST sort key (dependencies → priority → **rank**) — it breaks ties that today fall through to alphabetical order, and never outranks a dependency or a priority. `update-epic --priority` clears an epic's rank, since a placement among one band's peers means nothing among another's. |
| `set-active <id>` / `clear-active` | Set/clear the top-level active epic. Moving the pointer off an epic that owes a reconcile warns and keeps the obligation. |

**Link types are a closed vocabulary, and only two of them do anything.** `--link
"<type>:<epic>[:<reason>]"` validates both halves — an unknown `<type>` is refused with the
valid set, because a typo used to be stored silently and then copied as precedent by the next
agent reading `state.json`.

| Type | What it does |
|---|---|
| `depends-on` | **Read by the engine** — orders the queue so a blocker is listed, and picked by `/pm:next`, before the epic waiting on it. |
| `supersedes` | **Read by the engine** — marks the named epic replaced, for `/pm:triage` and for `integrity`. Lives on the epic that replaces. |
| `may-invalidate` | Protocol state written at a detour PUSH; carries the reconcile verdict. Nothing switches on the type. |
| `relates-to` · `blocks` · `resolves-blocker-for` | Annotation only — recorded for a reader, read by no behaviour. |

`resolves-blocker-for` is **not** a synonym for `depends-on`: the detour protocol puts it on the
detour naming the parent, so the equivalent `depends-on` edge points the other way. Links already
stored under some other type still load and still render — validation is on write only — and
`integrity`'s `link-of-unknown-type` check reports each one instead of guessing a repair.

**Clearing a field can cost more than the field.** Six of the eight clearable fields carry a stated
consequence, printed on stderr when a value was actually removed. `--clear external-url` drops the
PRIMARY dedup key the inward sync matches on, so the linked item is mirrored again as a **new**
untriaged epic on the next `/pm:sync`; `--clear external-id` drops the FALLBACK half of that key,
compared only when neither side carries a URL. `--clear plan` and `--clear spec` stop the epic
claiming that file, so the next `sync` registers it as a fresh untriaged epic — and no sync-ignore
tombstone is written, deliberately, because the epic survives and the clear may well mean *let sync
find this file's real owner*. `--clear parent` drops the epic out of the hierarchy;
`--clear review-mode` falls back to the lane's value, then the repo-global dial, which may be higher or
lower than the epic's own; there is no de-escalation guard, so nothing complains either way. Clearing an already-absent field prints nothing — there was no removal
to have a consequence.

**A flag with no value is refused, on every command that accepts it.** `--clear-links`,
`--no-deferrals` and `--done` are the three flags that legitimately carry none; every other flag
exits non-zero when its value is missing or blank, rather than writing the epic with the field
quietly absent. The rule lives on the shared flag registry rather than in each command — so
`add-epic`, `update-epic`, `add-many`, `record-gate-review`, `record-cross-spec-review` and
`release` cannot answer it three different ways, which is exactly what they used to do:
`add-epic --plan` with no value exited 0 and created the epic with no plan attached, while
`update-epic --plan` refused the identical mistake a minute later.

**Inline story mutation** — `--add-story "<title>"` (repeatable, and available on `add-epic`
and `add-many` too) appends `{ title, done: false }` to the epic's inline `stories[]`;
`--story <n> --done` marks the `n`-th story done, where `n` is **1-indexed** (`--story 1` is
the first story). Closes a recurring hand-edit-of-`state.json` risk — a naive JSON re-escape of
an em dash has corrupted the file before. Every flag rejects out-of-range/empty input and
writes nothing.

**`--story <n> --wont-do "<reason>"` — the third state a checklist needs.** A story's `done`
boolean holds two states and the record needs three: open, completed, and *deliberately not
being done*. Deletion is not the third state — removing the row destroys the evidence that the
work was ever projected — so the row and its title always survive and only the terminal state
differs. The reason is **required**: a terminal state with no recorded why reproduces the
original problem one level down. A disposed story leaves **both** sides of the progress ratio,
exactly as a `<!-- pm:lifecycle -->` task does (`3/3 stories · 2 disposed`), and a recorded
disposition is never silently replaced.

This adds **no new archive refusal.** The archive gate already refuses `--outcome delivered`
while any work is outstanding, and it counts inline stories along with any task source — so
an epic with an unticked story has been blocked since that gate shipped.

**What counts as a task.** The counter reads a `tasks.md` the way OpenSpec 2.1.0 does, so pm and
`openspec archive` agree on the total: a list item under `-`, `*`, `+`, `1.` or `1)`, holding one box
(`[ ]`, `[x]`, `[X]`, `[~]`, `[]`), counts as a task, and **only `x` or `X` is done**; any other marker,
including `[~]`, reads as open. A wrapped task counts once, and the `<!-- pm:lifecycle -->` exclusion is
unchanged.

**Stories and a task source count together, and an archived change is still read.** An epic's
progress is the UNION of its inline stories and its checkbox source — its plan file, or for an
openspec-lane epic the change's `tasks.md`. Neither hides the other: before 0.50.0 one
`--add-story` on an epic with a `tasks.md` at 1/3 made the tasks unread, and an archive recorded
`delivered` at `1/1` with two tasks open. And once the `openspec-archive-change` skill has moved
the change's directory, the checkbox source is the ARCHIVED `tasks.md` for every epic, not only a
backfilled one — so the archive gate's handoff demand no longer reads `0/0` at exactly the moment it
asks (two epics in pm's own record had been recorded `delivered` at 53/54 and 46/47 that way). Where
both parts hold open work, the refusal names each part's remedy and says both must be done. What was missing was an
honest way past it: the refusal's other remedy, the `<!-- pm:lifecycle -->` marker, cannot be
written on an inline story at all (there is no task source), which left only `--carried-to` —
naming a receiving epic for work that was *dropped* rather than moved, i.e. the fabricated
record that refusal itself warns against. On a stories epic the refusal now names the
outstanding stories first and offers `--wont-do` second, because the block is the reminder.

</details>

<details>
<summary><code>/pm:hierarchy</code> — Run a parent epic's children as a batched, unattended multi-agent harness</summary>

`plan-hierarchy --parent <id>` computes execution batches from `priority` + sibling
`depends-on` links (topological sort, cycle-rejecting). Dispatch is worktree-isolated: each
child runs as its own agent in its own git worktree/branch, never writes
`.conductor/state.json` itself, and converges back sequentially with the orchestrator as sole
writer of state transitions. An ordinary merge conflict is never a hard stop — it resolves via
a tiered ladder before ever reaching "ask the human."

**Discovery is dispatched too, not just the work.** The preflight scan is a full read of each
child's entire source, so running it inline for N children spends N whole documents of the
orchestrator's context before the first child is dispatched — and a subagent's transcript never
enters the parent's, only its report does. One subagent per child; same rule for any open-ended
search the run needs. The full-read requirement is unchanged: it is about depth, not about who
performs it.

</details>

<details>
<summary><code>set-autonomy &lt;id&gt;</code> — Grant an epic broad execution trust</summary>

Only after a mandatory preflight risk-scan (full read of the epic's source, not a keyword
grep). See the `conductor` skill's "Epic-level autonomy" section for the full process.

| Flag | Does |
|------|------|
| `--level off\|autonomous` | The trust level itself. `off` does NOT clear grants — see below. |
| `--preauthorize "<action>:<reason>"` | Pre-approve one specific action (repeatable). |
| `--preauthorize "category:<name>:<reason>"` | Pre-approve a whole class of routine actions (`filesystem`, `network`, `schema`, `external-api`) without enumerating each one. |
| `--revoke "<action>"` / `--revoke "category:<name>"` | Take a grant back. The inverse `--preauthorize` never had. |
| `--revoke-reason "<why>"` | Required by `--revoke`; refused on its own. |
| `--context "<note>"` | Record background/decisions supplied during preflight (repeatable). |
| `--notify "<what>"` | Durably record a WARN-class decision as it happens, not just for an end-of-epic report. |

**A revoke RECORDS rather than deletes.** The grant stays readable carrying its revocation and its
required reason (matching `--withdraw-gate-review` and `linkOnce`'s `superseded`), because
deleting it would make "authorised and then taken back" indistinguishable from "never authorised."
A revoked grant is never honoured and never restored. `--revoke` names the STORED value after the
same first-colon split `--preauthorize` applies, so whatever it stored is exactly what revokes it;
it refuses, writing nothing, when the action is empty, when the epic holds no grant by that name,
and when every matching grant is already revoked.

**`--level off` does NOT clear grants**, and re-arming reports what it restores. Deletion is not
the inverse of granting, so turning autonomy off leaves the grants live; `--level autonomous` then
prints the count and identity of the live grants it is arming, and says so explicitly when there
are none. A revoked grant is not restored by re-arming and is not in that report.

</details>

<details>
<summary><code>/pm:review-mode</code> — Set this repo's review-intensity dial</summary>

`set-review-mode --mode off|standard|thorough`: `off` (self-review only) · `standard`
(default — one fresh-context reviewer per gate) · `thorough` (two independent reviewers,
adjudicated). A single epic can set its own review via `update-epic <id>
--review-mode`, raising or lowering the repo's dial (the epic's value wins; `profile --epic <id>` names the
layer it came from).

</details>

<details>
<summary><code>/pm:profile</code> — Set and read the execution profile</summary>

The execution profile says how intensely to review, which model and effort each job role runs on, and
how often you report. Three fields: `review` (`off|standard|thorough`), `model` (per role
`plan|implement|test|review|mechanical|rudimentary`, a `{model, effort}` pair; `model` is `fable|opus|sonnet|haiku`, and every
model except `haiku` takes an effort) and `verbosity` (`quiet|verbose`). Each role has a built-in default pair, applied when nothing sets it and never
stored: `plan` `opus` (`high`), `implement` `sonnet` (`medium`), `test` `sonnet` (`low`), `review`
`opus` (`high`), `mechanical` `sonnet` (`low`), `rudimentary` `haiku`. `/pm:init` recommends accepting them
(it records nothing). To have a top-tier model build one epic straight off its finished plan, set
`--model implement=fable:<effort>` on that epic.

Each field resolves on its own, most specific first: **epic, then lane, then project, then the
default** (`review: standard`, `verbosity: quiet`, and each model role's default pair). Set the project or a lane
with `set-profile [--lane <lane>] --review … --model <role>=<model>[:<effort>] --verbosity …`; an epic
sets its own with `add-epic` / `update-epic` (`--review-mode`, `--model`, `--verbosity`) or
`add-many`. An epic may lower a value as well as raise it. Every set has an inverse:
`set-profile --unset review|verbosity|model|model:<role>` and, on an epic, `--clear` or
`--clear-model <role>`. `profile [--lane <lane> | --epic <id>]` reads the effective values back and
names the layer each came from; an epic that lowers a value names the one it overrides.

The engine only records and emits the profile, into the managed rules block and the session brief. It
never dispatches an agent or checks which model ran. Full reference: `commands/profile.md`.

</details>

<details>
<summary><code>/pm:gate-guard</code> — Inspect the reconcile-gate guard</summary>

A hard `PreToolUse` guard blocking `Edit`/`Write`/`NotebookEdit` while the active epic still
owes a reconcile — **on by default and unconditional** for that specific case; `set-gate-guard
off` no longer bypasses it.

The matcher covers **`Bash`** too, where it blocks only a member of a closed, documented list of
write shapes (a redirection into a file, an in-place stream editor, `tee`, a copier, `git apply`,
destroying the conductor record) and passes everything else. The list is incomplete by
construction and the block says so, naming the matched shape with a fixed label and stating that a
Bash write is forbidden whether or not the check detects it. Destroying `.conductor/state.json` is
on the list because the guard is dormant while no record exists — deleting it turns the block off
— and the record match is the exact path, so the engine's own `rm .conductor/state.json.lock`
remedy stays runnable. An invocation of pm's own engine is never itself a write shape, so the
commands the gate names as its exit (and `drop-detour`) stay reachable; a redirection in the same
segment still blocks. Two fail-open modes are named: an unreadable record allows every Bash call
carrying a command, and an absent record leaves the guard dormant.

</details>

<details>
<summary><code>/pm:triage</code> — Screen an incoming ask against the whole backlog</summary>

`list [--status <status>] [--lane <lane>] [--linked-to <epicId>] [--json]` answers "which epics exist" from the
engine, so an agent no longer reads `.conductor/state.json` and guesses its shape: it prints one line per epic, or
`{count, epics}` with `--json`, and `--linked-to` is incoming (the epics carrying a link to that id, which is the
deferral-list question). Read-only; see `commands/list.md`. It filters fields; `triage` reads an ask.
Each `--json` row also carries `release`, `createdAt`, `description` and `outcome` (copies of the epic's own fields, never inferred:
`null` when absent, except `outcome`, which is `null` with no disposition and `"unknown"` when the recorded outcome is outside the known vocabulary or not a string), so a pass can ask how long an epic has sat and what finished ones delivered.

`/pm:backlog-grooming` is the sprint-planning pass `triage` is not: `triage` screens one ask at registration, this
re-reads the whole OPEN backlog (one `list --status <s> --json` per open status), runs `triage` on suspects, and
proposes merges, declines and dead-premise findings, naming the epics it judged alive. It writes nothing until you
confirm, then records each consolidation as a disposition (`--outcome superseded|declined`, a `supersedes` link on the
survivor), never `remove-epic`. Findings cite epic ids, verb output and shas, never line numbers. No new verb or flag;
see `skills/backlog-grooming/SKILL.md`.

`triage "<the ask>"` runs BEFORE `add-epic`. The dedup the conductor already had is
identity-based — same id, or the same `externalUrl` — which stops `/pm:sync` mirroring an issue
twice and does nothing about *the same ask arriving under a different name*. This returns the
existing epics that share **distinctive** vocabulary with the ask (each with the shared words
that put it there, a flag for the ones already superseded, and the release each belongs to), the
lane this repo's routing picks, the backlog's current shape, and the open releases with their
intents. `triage --ask=<text>` takes an ask that starts with a dash, as `suggest-lane --ask=` does.

It emits `verdict: null` and means it: the engine computes what is worth READING and never
decides whether two asks are the same — that is judgment, and judgment is the agent's. Record
what you conclude with `--link "supersedes:<id>:<why>"`, or end an ask you are turning down with
`update-epic <id> --status archived --outcome declined --reason "<why not>" --no-deferrals` —
because declining by never registering the ask destroys the record that anyone considered it.

</details>

<details>
<summary><code>/pm:boards</code> — Publish the backlog and release-plan boards</summary>

`/pm:boards` loads the `project-boards` skill, which publishes two pages with the Artifact tool, a backlog board and a
release-plan board, and refreshes them after `/pm:sync`, a status change, a `release` or `mission` write and a gate
record. It stops while the boards are off. Page titles name the project (`<project name> Backlog`, `<project name> Release
Plan`, from `set-project`), every id shown is the engine key (`PM-256`) with the slug beside it, and a field a page needs
that is still unset shows a card naming the command that sets it. The release plan reads the mission and "we are here" as
one header, keeps only in-progress and planned releases in its roadmap, and lists shipped releases in a Shipped table
that says, for a release that did not ship everything, what did not ship and why. See `commands/boards.md` and
`skills/project-boards/SKILL.md`.

First population opens with "Derive, then confirm": the agent drafts the mission, why-now, where things stand, release
themes and epic summaries from the README, `CLAUDE.md` or `AGENTS.md`, `board --json`, the records and `git log`, marks
anything it could not ground as UNGROUNDED, and asks you only about the gaps and for confirmation. It never invents a
mission.

The boards are on by default (an absent setting reads as on). `set-boards off` records `state.boards = {enabled: false}`
and removes the `## Boards` rules section and the brief's boards line; `set-boards on` removes the setting again.
`board --json` keeps working whichever way it is set, and `upgrade` prints `boards: on (default)`.

**Initiatives, release purpose and the 80/20 report.** An initiative is a multi-release effort delivering one capability. A
release names its primary initiative (`release <id> --initiative <id>`) or declares itself `--maintenance`. Every member in any lane is counted
once as `health` (bugs, security, dependency and stack upgrades, deprecations, test and tooling debt), `initiative-work` or
`unaligned`; the health share is checked against a fixed 20% target and flagged as drift below 10% or above 30%, with
`--split-reason` recording why. `release show` prints the purpose, the split, a warning when no member serves the primary, and how many epics
joined after the first member started. Vocabulary: the MISSION milestone is a release id on the mission (`mission --milestone`, the critical path); an INITIATIVE
milestone is a stable `mN` step inside one initiative, reached with evidence, and has no release field.

**The off-mission challenge.** While an initiative is open, an epic leaving `untriaged` with no `--kind`, no `--initiative` and no recorded
reason gets one stderr warning (never a refusal; `claude-code` epics are exempt), and `release --member` warns once for an epic not serving the release's primary.
Answer it once with `--off-mission-reason` or `--off-initiative-reason` and it stays quiet. Two rules-block sections carry this to every
session: `## Initiatives` (while an initiative is open) and `## Mission non-goals` (while the mission has a non-goal).

| Verb | What it does |
|------|--------------|
| `board [--json] [--archived <n>\|all]` | a read-only, versioned (`schemaVersion` 1) snapshot: counts, mission and milestone, releases with a derived `status`, `criticalPath`, `progress` and `unshipped`, the open epics in `PROJECT.md`'s order, a window of ended epics, and `rejected[]` for any id or URL it would not emit; it also carries `initiatives`, `missionNonGoals`, and per release and epic the planning fields below (all additive, `schemaVersion` stays 1). Plain `board` prints three lines |
| `mission --statement "<line>" --reason "<why>"` | records the mission; `--end`, `--milestone <releaseId>` / `--clear-milestone`, `--add-criterion` / `--remove-criterion` and `mission show [--history]` complete it. Releases at or before the milestone, by `--order`, are marked critical path. See `commands/mission.md` |
| `initiative <id> --title "<line>" --capability "<line>"` | records an initiative, a multi-release effort delivering a capability: `--source` (or `UNGROUNDED`), `--off-mission-reason`, initiative milestones (`--add-milestone`, `--reach-milestone "mN:<evidence>"`), `--end --outcome delivered\|abandoned\|superseded --reason`, `--reopen`, and `initiative show [<id>] [--history]`. Never deleted. See `commands/initiative.md` |
| `--add-non-goal "<line>"` / `--remove-non-goal "nN:<why>"` | what a record will NOT do, on `mission`, `initiative`, `release`, `add-epic` and `update-epic` (`add-many` reads a `nonGoals` array). Repeatable, one line of at most 300 characters; ids are per record (`n1`, `n2`, ...) and never reused. Removal marks the entry with its reason and keeps it (`show --history` lists it). A milestone carries none |
| `release <id> --initiative <id>` / `--maintenance` / `--clear-initiative` | a release's purpose: its primary initiative, or `--maintenance` to declare it serves none (each replaces the other; `--clear-initiative` removes either; `release here` refuses all three). The release goal is the existing `--theme`. `release show` prints the purpose |
| `release <id> --split-reason "<line>"` / `--clear-split-reason` | why a release departs from the 80/20 split (one line, at most 400 characters). It changes neither the split nor `drift` |
| `add-epic` / `update-epic` / `add-many` `--initiative`, `--secondary-initiative`, `--kind`, `--off-mission-reason`, `--off-initiative-reason` | epic planning fields: one primary initiative (stamps `initiativeJoinedAt`), repeatable secondaries (inverse `--remove-secondary-initiative`), `--kind initiative-work\|health`, and the two recorded answers to the challenge below. `update-epic <id> --clear <field>` unsets each scalar. See `commands/epic.md` |
| `set-project --name "<name>" --key <KEY>` | the project name (at most 60 characters) and a two- or three-letter key; `--unset name\|key` removes one. Every epic carries an integer `number` assigned at registration, and the key shown is `<KEY>-<number>`. See `commands/set-project.md` |
| `set-boards on\|off` | the switch above |
| `release <id> --theme --rationale --exit --order --size` | a release's plan fields (each text field one line of at most 400 characters); `--clear <field>` removes `theme`, `rationale`, `exit`, `order`, `size` or `target` (`release --clear target` is the inverse of `--target`) |
| `release here <id> [--text] [--next]` | records where the project is; `release here --clear-here` removes it. `release show` marks the `here` release `(here)` |
| `add-epic` / `update-epic` / `add-many` `--summary`, `--why-now` | one line per epic (at most 200 and 300 characters); `update-epic <id> --clear summary` and `--clear why-now` unset them |

</details>

<details>
<summary><code>/pm:lane-routing</code> — Per-repo lane-routing overrides</summary>

`set-lane-routing --add "<match>:<lane>" [--add …] | --remove "<match>" | --clear` defines
keyword/glob rules checked before the generic lane heuristic — for when "anything touching
billing always goes through openspec" needs to be a rule, not a CLAUDE.md carve-out.
`suggest-lane "<free text>"` looks one up; `suggest-lane --ask=<text>` is the same lookup for a
text that is shaped like a flag (`--limit=5 ignored`, `--help`), which cannot be passed positionally
because the engine classifies the token, not the shell word. The positional form is unchanged;
passing both is refused. The emitted tracker recipes use `--ask=`.

**It is an input, not an answer.** Routing reads THE ASK — words, size, the overrides recorded
here — and nothing else; it cannot ask whether the work serves something the project already
committed to, because pm holds no milestone or product context to weigh beyond the release records `triage` lists. So the tie-break is
asymmetric: `claude-code` means no spec, no plan, no gate and no stories, over-processing costs
hours and under-processing costs the record permanently, and an unresolved routing question
therefore resolves **away** from `claude-code`, never into it. Departing from the suggestion is
expected — record why on the epic (`update-epic <id> --notes "lane: <chosen> not <routed> —
<why>"`), which every path that registers an epic now asks for, not just the mirrored ones.

</details>

<details>
<summary><code>/pm:tracker</code> — Make the conductor aware of an external issue tracker</summary>

Detects signals, confirms with you, and records the tracker (Jira/GitHub/Linear) — the engine
never calls the tracker itself; it only shapes the instructions it emits for you to act on.
`set-tracker --direction inward|outward|both` sets which instructions those are; a **new** primary
with no `--direction` defaults to `inward` regardless of vendor (see
[Direction is configuration, not a vendor rule](#direction-is-configuration-not-a-vendor-rule)).

</details>

<details>
<summary><code>/pm:feedback</code> — File a bug report or feature request</summary>

`/pm:feedback [bug|feature] "<summary>"` gets a bug report or feature request to `cfdude/pm`
through whichever of three channels the machine can actually use. All calls are agent-invoked;
the engine itself never touches GitHub.

**`gh` and an authenticated GitHub account are an OPTIONAL dependency, not a requirement** (#105).
The report is written to `.conductor/feedback/` **first**, on every path, so nothing is lost when
a channel fails. Then, in order of least friction:

| # | Channel | Needs | Notes |
|---|---------|-------|-------|
| 1 | `gh issue create` | `gh` installed **and** `gh auth status` clean | Preferred whenever available — no browser, no login, and it dedups against open issues first |
| 2 | Prefilled `issues/new?title=…&body=…` URL | a browser | No credential touches the plugin, and the issue is attributed to whoever hit the bug. ~6 KB URL ceiling ≈ **~3 KB of raw body**; longer reports are truncated with a pointer to the local file |
| 3 | `bugs@pm-plugin.dev` | an email client | For users who don't have — or don't want — a GitHub account, so declining GitHub never means losing the feedback |

Both checks are run before any `gh` call, and a missing one is "this channel is unavailable"
rather than an error. `curl` is not a substitute for channel 1: anonymous issue creation returns
HTTP 401, and a PAT is strictly worse than `gh` (same account requirement, hand-managed token).
The dependency was never on the CLI — it is on holding a GitHub credential at all.

The inward **tracker sync** (`/pm:sync` against a `github-issues` tracker) also needs `gh` plus
an authenticated account, and unlike feedback it has no credential-free fallback: listing issues
is a read, and anonymous listing is not available. The emitted rules block now states that
preflight and tells the agent to STOP that section rather than report a sync it could not
perform.

The CLAUDE.md rules block includes an unconditional "Feedback" section encouraging the agent
to use this proactively — file a bug/limitation/friction point (or ask "want me to file this
as feedback?") instead of silently working around it. Recurring friction that never gets
reported is a product failure the same way a crash is; this section exists because that
happened here for real (see `df-update-epic-no-story-toggle-verb`).

</details>

<details>
<summary><code>/pm:changelog</code> — Show what changed in the plugin</summary>

The changelog delta between this repo's stamped `pmVersion` and the currently installed
version.

</details>

<details>
<summary><code>/pm:upgrade</code> — Upgrade this repo's conductor state/rules</summary>

Refreshes the managed rules block (`write-rules`) in whichever file the recorded platform
reads, runs any pending migrations — including stamping `platform: "claude-code"` on a
pre-0.24.0 state file that predates the field — re-renders `PROJECT.md`, and stamps the new
`pmVersion`. Idempotent — safe to run more than once. Requires `/reload-plugins` first if you
just updated the plugin (the SessionStart briefing tells you when).

The engine also exposes `rules-target`, a read-only query printing the absolute path of the file
the recorded platform's rules block belongs in (resolving that platform's first-match-wins
chain). It exists so tooling around pm never has to mirror the chain — a second copy of platform
knowledge is drift waiting to happen. Unlike `write-rules`, it records nothing.

After showing the changelog delta ("What's new in pm"), the agent reviews each `Added`
headline and recommends adopting any opt-in capability that's relevant to this repo's current
`.conductor/state.json` (e.g. secondary trackers, `thorough` review mode) — one line, one
reason, the command to run. It never enables anything itself.

`upgrade` also reviews the opt-ins this repo has **never** adopted, on every run, because the
changelog delta only names what a release added (gh#210). After the delta it prints one `opt-ins`
line of what is adopted and one `NOT SET` line per opt-in that is not, each naming the command that
adopts it (`set-review-mode --mode …`, `set-lane-routing --add …`, `set-activity-log on`,
`set-tracker --system …`, `set-spend-tracking on`, `set-spend-guard …`). It reads `state.json` from a registry
in `scripts/lib/opt-ins.mjs` and enables nothing. It ends with two measured lines: the managed
rules block on disk and the SessionStart brief (bytes and estimated tokens, bytes/4).

**The SessionStart brief is capped at 16384 bytes.** It grows with a repository's history (78,275
bytes on pm's own repo before the cap), so over the cap the hook shortens only its lists: RELEASES
(the 3 most recent), DISPOSITIONS, GATE REVIEWS, HANDOFFS and EPIC LINKS (the first 5 each), every item
line trimmed to 240 characters, each list ending in `(+N more — see PROJECT.md "<section>")`. Warnings
and obligation blocks are never cut: if they alone exceed the cap they are sent whole and the marker says
so. A brief under the cap is unchanged, PROJECT.md's "Briefing" and the PreCompact snapshot stay uncapped.
`rules --sections` prints the managed rules block's per-section sizes, ranked, so the cost of each
section is visible.

**If an upgrade goes wrong, git is the rollback.** `.conductor/state.json` is git-tracked, so
commit `state.json` before upgrading (a restore discards every uncommitted state change since
the last commit, not only the migration's), then `git restore .conductor/state.json` and
`/pm:status` to re-render `PROJECT.md` from the restored file.

**An upgrade can refuse, exit 11, and write nothing** — `pmVersion` included — when the rules
file's managed-block markers are malformed (an orphan BEGIN or END line, or two blocks) or
`state.json` cannot be read. See *Troubleshooting* under Guard & Automation.
Rolling back state does not require rolling back the engine — every added field has a
documented absent-value default, so the current engine behaves identically on an older state
file. Rolling back the *engine* is a separate plugin-level operation: pin the marketplace
source to the prior ref and `/reload-plugins`.

</details>

<details>
<summary><code>release &lt;id&gt; --intent "&lt;what&gt;" [--target &lt;date&gt;] [--member &lt;epicId&gt;] [--defer "&lt;epicId&gt;:&lt;why&gt;"] [--unmember "&lt;epicId&gt;:&lt;why&gt;"] [--undefer "&lt;epicId&gt;:&lt;why&gt;"] [--deliver \| --undeliver] · <code>release show [&lt;id&gt;]</code></summary>

`state.releases[]` holds `{id, intent, target, deferred[]}`. Membership is recorded **one-way** as
`epic.release`, so the release and the epic can never disagree about whether an epic is in it, and
the engine proposes membership for nothing.

`--defer <epicId> --reason "<why>"` records a **deliberate exclusion**: the epic stays in the
backlog rather than being ended, and the reason survives the release closing. That is the same
reason-bearing disposition record used at the other three scopes (an epic ending, a deferral in a
design doc, a handoff), applied to release scope. `PROJECT.md` and the briefing render
`<release>: N epics, M deferred`, with every deferral's reason reachable from `state.json`.

Without it, "we deliberately cut X because Y" survives only in a conversation transcript — which
is exactly the failure this release exists to fix.

**`release <id> --deliver` records that the release shipped, and `--undeliver` takes it back.** The marker is `release.delivered = {recordedAt}`; it is a marker, not a judgment, so no reason is demanded. `integrity`'s `delivered-release-epic-left-open` reads it and reports every open member not in `deferred[]`; a release with no marker keeps the member-derived reading, now worded as inferred. `--undeliver` is refused when there is no marker, and both flags together are refused. See `/pm:status`.

**`release show [<id>]` reads one back** — intent, target, the **derived** members, the deferrals
with their reasons, the cross-spec verdict, and any amendments; with no id it lists every release.
Membership being derived is right, but nothing ever presented the derived view, so a reader who
opened the release object saw `deferred[]` populated and members absent — "exclusions and no
members", the opposite of the truth. It is a pure read. `show` is reserved as the first positional,
so a release cannot be named `show`.

**The release candidate is reviewed once, as a whole, and `release show` reads the result back.** The
`release-candidate` skill is the procedure: batch the release's work by area, merge every worktree
into one candidate, run one fresh-context review round over the candidate range (the reviewer budget
is a maximum, and reopening after the round needs a Critical finding), fix, then record the SAME
`baseSha..headSha` as every member's Gate 2 with `record-gate-review` and attribute the fix commits
with `update-epic --attribute-commit`. `release show <id>` prints a derived `candidate review:` line
from those Gate 2 records (nothing is stored): `converged at <sha>` only when every candidate member
(not archived, at least one attributed commit) carries a passing verdict over one shared base AND head;
otherwise `NOT converged`, listing each distinct range, each member with no verdict and each member
whose verdict is `fail`.

**A new release id must match `^[a-z0-9][a-z0-9._-]*$`**, checked before the missing-intent refusal
and before any write; a release stored before the rule is still updated and shown by its id.

**`--unmember` and `--undefer` are the two inverses**, each requiring its reason inline
(`"<epicId>:<why>"`) or via `--reason`, and each recording it in the release's `amendments[]` where
`release show` renders it. `--unmember` is not `--defer` renamed: `--defer` records an exclusion
(considered and cut), `--unmember` says the pointer should never have been there. `--undefer`
removes an exclusion, keeps what it said, and does **not** make the epic a member. The implicit
undefer `--member` has always performed is now recorded the same way, marked `via: "member"` and
carrying no invented reason.

**Nothing a release recorded disappears silently.** `--member` on an epic that belongs to another
release still moves it, and now records the move on the release it left — an `unmember` amendment
with `via: "member"` and `to: "<new release>"` — and says so on stderr, so `release show <old>`
reads "moved to `<new>`" instead of quietly holding one epic fewer. Re-running `--defer` with a new
reason keeps the old one as a `redefer` amendment (`was`, `wasRecordedAt`); the same reason again
writes nothing.

**`--defer` also takes its reason inline** — `--defer "<epicId>:<why>"`, split on the first colon,
the same rule `--deferral` uses — because deferral was one concept spelled three ways across two
verbs and no two agreed. `--deferral` now accepts `::` as well as `:` for the same reason, and
`--declined-deferral`'s help says why its double colon is deliberate: both of ITS halves are free
text, so first-colon would truncate a `<what>` that carries one.

</details>

<details>
<summary><code>integrity</code> — Read-only audit of the record itself</summary>

Reports records that **cannot be true**: an archived epic whose task source exists with nothing
ticked, one change registered under two lanes (keyed on the date-prefix-stripped id), a gate
verdict whose recorded range does not reach the commits its note cites, a gate recorded as
bookkeeping rather than review, a `delivered` epic that attributed no commits, an archived
openspec-lane epic with a passing Gate 2 and no (or a withdrawn) Gate 1, an epic archived with an `ungated` Gate 2
(no review from anyone), an archived openspec-lane epic whose Gate 2 was withdrawn and not recorded
again (`archived-with-withdrawn-gate-2`), an epic the archive-drift heal flipped that reads `outcome: unknown`
while carrying a passing Gate 2, an epic sitting in a status the engine does not define, a dangling
epic reference, an archive directory no epic corresponds to, **a recorded commit sha this repository can no longer resolve**, an epic still
open in a release that has already delivered, an epic another epic declares it supersedes
that never ended, a `github-issues` tracker whose recorded repo is not `[HOST/]owner/name`
(`tracker-repo-not-a-github-repository`, which gets no `gh` listing step until it is re-recorded),
a `delivered` openspec epic whose archived spec deltas never reached `openspec/specs/`
(`delivered-epic-spec-deltas-absent`), two epics holding one tracker item (`tracker-item-held-by-two-epics`), an epic whose Gate 1 verdict reads stale because a reviewed artifact was amended (`gate-1-verdict-stale`: names the changed files and `record-gate-review <id> --gate 1 …` to re-record; a legacy verdict with no digests is `unverifiable` and not reported), a change present both live and under `archive/` with identical content (`archived-change-also-live`), a failing gate verdict recorded after the merge (`late-failing-gate-review`), and an archived `delivered` epic that no longer meets what `delivered` requires (`archived-delivered-fails-delivered-obligation`). Each remedy is printed under `/pm:status`.

Two more shapes it names: `attributed-commits-hold-duplicates`, an epic whose `attributedCommits` names one
commit more than once (written by an engine older than 0.52.0, which made attribution once-only, or by hand;
"the same commit" means equal spelling, or a short sha and the full name it abbreviates), with the epic, its
entry and distinct-commit counts and the repeated commits, and no remedy, because the gates read the set and
no verb removes one entry from the append-only array; and `gate-1-verdict-stale` above. A read of `state.json`
that repairs nothing.

**The spec-sync check reads git's INDEX.** For each `delivered` openspec epic whose change is
archived, every ADDED/MODIFIED header (and RENAMED `TO`) of its archived delta specs must be under the
main spec's `## Requirements`, and every REMOVED header (and RENAMED `FROM`) must not be — headers
only, with a later archived change that touched the same header discharging it. The main spec is read
from the index in one `git cat-file --batch` (the working tree would have passed 0.48.0's real loss:
its archive rewrote two main specs, the commit staged only `openspec/changes`, and a hard reset then
discarded four requirements). Between `openspec archive` and `git add` a correct archive is reported
too — stage `openspec/` whole and it clears. It is a standing condition, never a refusal, reported by
`integrity`, the SessionStart briefing and the `render` verb's printed output, and never written into
`PROJECT.md`. Its remedy: make the main spec hold what the archived delta requires, then
`git -C <conductor root> add openspec/`.

**The release one closes a real loop.** A release object carries no delivery marker, so "this
release delivered" is read from its members: at least one holds a `delivered` disposition, and
none is `active` or `paused` — a staged release still in flight stays silent. Every member left
non-terminal that the release's own `deferred[]` does not name is reported, because the record
says neither that it shipped nor that it was cut. That is the shape of #137: 0.27.0 shipped, all
twenty of its member epics stayed `queued`, and `next` recommended two P0s that had shipped hours
earlier. Both new checks report only epics whose status is non-terminal, so neither can add a
finding for work that has already ended. The finding offers two alternatives, each clearing it on
its own: archive it — naming first what `delivered` requires (a Gate 2 re-record with its range for
an openspec member never reviewed, and `--carried-to <epicId> --reason "<which tasks moved>"` on
the archive for a checkbox source with open tasks) — or `release <id> --defer <epicId> --reason
"<why>"`.

**That last one has a deadline.** The shas in `attributedCommits` and in a gate verdict's
`baseSha`/`headSha` *are* the evidence — "a reviewer read this range" is only checkable while the
range exists. A squash-merge leaves every commit on the merged branch reachable from no ref, and
the next `git gc` deletes them (default `gc.pruneExpire`: two weeks); measured on this repo right
after a release, 36 recorded shas were reachable from nothing while every check stayed green. The
check separates **orphaned** — still in the object store, recoverable *now* with `git tag` — from
**already gone**, and reports nothing at all in a clone that resolves none of the record, because
a fresh, shallow or single-ref clone lacks that history rather than having destroyed it.

**An epic in an undefined status is invisible to the checks that would surface it.**
`KNOWN_STATUSES` is enforced on write — `add-epic`, `update-epic` and `add-many` each refuse a
status outside it — so a value outside the set never arrived through a verb; the read side has
always accepted whatever was stored and must keep doing so, or an existing state file stops
loading. The consequence is the half a reader cannot deduce: such an epic is not `archived`, so it
is **non-terminal to every rule that tests for the archived status**. It is skipped by all the
completion-shaped checks above, which makes the record read cleaner than it is, and every
`depends-on` edge pointing at it reads unsatisfied forever — whatever waits on it stays blocked,
and it absorbs their effective priority for as long as the value persists. Measured across 27
distinct upstreams before this shipped: **26 epics** sitting in `status: "done"`. Reported, never
repaired: which legal status an undefined one should become is a judgment about what happened to
the work.

**Expect a burst of `heal-archived-epic-passed-gate-2` on your first run after upgrading.** Every
repo that followed the documented `openspec-archive-change` skill → heal flow lands on `outcome: unknown` rather
than `delivered` — the migration only stamps epics already `archived` in state, and the heal flips
the rest afterwards — so they miss it by one step. That is expected, not a bug; run the step the
finding prints — a stories source's `update-epic <id> --story <n> --done` first where a story is
open, or the archive carrying `--carried-to <epicId> --reason "<which tasks moved>"` for a checkbox
source with open tasks, rather than the bare `--outcome delivered --no-deferrals` the gate refuses on
open work — and the archive gate lets an agent replace an engine stamp, so nothing is frozen at `unknown`.

Every check is reported with its count **including the ones that found nothing**, so a check that
measured nothing is visibly a check that ran. It writes no state, blocks no command and repairs
nothing — each finding names the epic, and the remediation is a command you run.

</details>

<details>
<summary><code>claim</code> / <code>unclaim</code> / <code>owners</code> — Who owns this epic, and is this repo quiescent?</summary>

For multi-session and multi-repo work. An orchestrator dispatching epics into a sibling repo's
conductor needs to know whether a session is mid-operation there before it writes, and needs to
tell *in progress* from *abandoned when a session died*. `state.json` could answer neither.

```bash
node scripts/conductor.mjs claim   <epic-id> --session <name> [--ttl <minutes>] [--steal]
node scripts/conductor.mjs claim   --repo    --session <name> [--ttl <minutes>] [--steal]
node scripts/conductor.mjs unclaim <epic-id> --session <name> [--steal]
node scripts/conductor.mjs owners  [--json]
```

`--session` is required; `PM_SESSION` supplies it, and an explicit flag outranks the environment.

**Which sessions wrote an epic.** `--session <name>` (fallback `PM_SESSION`) is accepted on every verb whose
save can change an epic, not only `claim`. When such a save changes an epic and an identity resolves, the
same write appends it to `epic.sessions`: one `{session, firstAt, lastAt}` entry per distinct name, in
first-seen order, with only `lastAt` moving on a later write. It says which sessions wrote the record, not
who did the work. No identity, no field; a write that changes nothing records nothing; a hook's save never
stamps. The name must be non-blank, at most 128 characters, with no control character, and is now checked
for every non-hook verb before any write, so a `claim` with a control character in it is refused where it
used to be stored. `sessions` is engine-written history with no clear and needs no migration.

**It is advisory, and that word is load-bearing.** `claim` and `unclaim` are the *only* verbs that
refuse because of a claim — everything else writes to a claimed epic exactly as before. When two
sessions both claim, the second is told who holds it and until when and **exits non-zero having
written nothing**; there is no silent-corruption reading because it is not a write. The real
write race is handled separately, by `state.json`'s revision guard, which `--steal` does not
touch. A marker nobody honours is worse than none, so exactly one surface refuses: the one whose
whole job is coordination.

**What expires a claim** is its own stated TTL, recorded on the claim (default 120 min for an
epic, 30 for the repo marker). Deliberately a TTL rather than a heartbeat: a heartbeat nothing
beats is `claimedAt` in a costume, and it makes staleness wrong in both directions. Re-claiming as
the same session extends it. Claiming over an expired claim needs no `--steal` and reports the
takeover; archiving an epic clears its claim. `--ttl` is capped at 10080 minutes (7 days) and a
larger value is refused with nothing written; a stored claim whose expiry cannot be computed —
including one written with a longer TTL before the cap — reads as expired (`expired at an
unreadable time`), never as live and never as a crash.

**What reports a stale one:** `owners` when asked, and `integrity`'s `advisory-claim-shape` check
when nobody thinks to ask — which matters, because a stale claim is by construction left by a
session that is no longer there to ask. `owners` is behaviourally verified read-only, so an
orchestrator can point it at a repo it does not own.

### A deployed checkout is not a workspace

**New in 0.42.0.** `.conductor/state.json` is git-tracked by design — it is the backup, and
`git restore` is the documented undo. So a repository that deploys by checking *itself* out carries
that file in the deployed copy, and pm's dormancy guard (which asks only whether the file exists)
read that tree as a workspace.

When **HEAD is detached**, pm now writes no session bookkeeping there — no commit observation record, detour
log, brief snapshot, session claim or activity log — and any verb that does write says so, naming
the tag when HEAD is exactly at one. Read-only verbs stay silent, because reading a deployed
checkout's record is a legitimate thing to want.

It warns rather than refusing: detachment is a deliberately cheap signal whose false positives —
a bisect, reviewing an old release, and every CI checkout — are cases where suppressing session
bookkeeping is right anyway. Filed as `#175`, and measured in a production tree that had
accumulated all three breadcrumbs plus an upgrade the next deploy would have discarded.

The repo-level "some session is mid-operation here" marker lives in a git-ignored sidecar,
`.conductor/session-claim.json`, not in `state.json` — it answers *is it safe to write to
`state.json`*, so putting it in the file it is worried about would invert its purpose. Release it
when you are done touching the conductor, which is strictly later than when the work is done.

</details>

<details>
<summary><code>activity</code> / <code>set-activity-log</code> / <code>purge-logs</code> — What did this conductor actually do?</summary>

`state.json` is a snapshot of the present. It cannot answer a single question about *how* a
project got there. **Off by default**; on in the maintainer's repos.

```bash
node scripts/conductor.mjs set-activity-log on|off
node scripts/conductor.mjs activity [--since <iso>] [--epic <id>] [--json]
node scripts/conductor.mjs purge-logs [--kind activity|conflicts|detours|all] [--keep <n>] \
                                      [--over <size>] [--older-than <days>] [--dry-run] [--yes]
```

**The reader ships with the writer — that was the condition, not a nicety.** A log nothing reads
is a data graveyard: write-path complexity, rotation, retention and a purge CLI all paid
immediately, for a benefit that stays speculative. So every section `activity` prints answers a
question the feature was filed to answer — time to pickup, detour frequency, lane distribution and
re-routes, gate verdicts in sequence, and **out-of-band writes**.

That last one is why it earns its overhead. Every event carries the `state.json` revision **range**
it covers, so a revision the file reached that no event accounts for is a write the engine did not
make — a hand-edit. That is a gate defeated silently, previously discoverable only by `jq` across
15 repos, turned into a query. (The range, not a single number, is load-bearing: `update-epic`
saves twice, and a single-number event would report every ordinary write as a hand-edit.)

Events are **derived** by diffing `state.json` across one invocation, from a single point in the
engine's dispatch — not emitted by hand from each of the ~25 verbs that write state. A list of emit
sites typed from memory goes stale the moment a verb is added, and a verb that forgot to emit would
be invisible in exactly the log built to find invisible things. It is registered on
`process.on("exit")`, because one mutating verb writes state and then calls `process.exit()`.

Sized rather than guessed: **128 KB segments** (≈680 events ≈ 37k tokens — a segment must be fully
readable in one pass), named `activity-<ISO start>.log` so retention and `--since` are answerable
from the filename without opening a file, and **1 GB total per project**, oldest first, pruned at
the rotation boundary only. `.conductor/activity/` is git-ignored by `init` and by `upgrade`.

`purge-logs` refuses to guess twice: with no selector it removes nothing, and without `--yes` it
prints the plan and removes nothing.

</details>

<details>
<summary><code>set-spend-tracking</code> / <code>spend</code> — Which epic, phase, role and model did the tokens go to?</summary>

Spend tracking is an opt-in developer feature: it is **OFF by default** and is turned on with `set-spend-tracking on` (there is no separate config command). It is on in pm's own repository.

An **opt-in, off-by-default** record of token spend, built read-only from Claude Code's own
transcript files. Nothing is read until you opt in, and then only by `spend`: no hook reads a
transcript, and a repo with tracking off pays nothing new on any hot path.

```bash
node scripts/conductor.mjs set-spend-tracking on|off
node scripts/conductor.mjs spend [--epic <id>] [--since <iso>] [--until <iso>] [--json] [--no-ingest]
node scripts/conductor.mjs spend --clear [--timeline] [--yes]
node scripts/conductor.mjs spend --rebuild [--yes]
```

`enabledAt` is written on the first `on` and never moves; `init` and `upgrade` never turn it on,
and `upgrade` lists it as `NOT SET` until you do. `spend` ingests incrementally, then reports
per-epic totals split by actor, role, phase, gate round and model tier. The ledger stores counts and
identifiers only, never prompt or response text, and lives in the main working tree's git-ignored
`.conductor/spend/`.

**Attribution** is computed when the ledger is read: a sub-agent by a `pm-spend: epic=<id> role=<role>
phase=<phase> [round=<n>]` line that the rules block asks you to begin each dispatch prompt with
(emitted only while tracking is on); orchestrator spend by an active-epic timeline the engine records;
everything else lands in an **unattributed** bucket, by reason, that the report always prints, with a
coverage share. Spend made while tracking was off is never credited to an epic.

**Invalid markers are named.** A marker whose `role`, `phase` or `round` is invalid lands under `invalid-marker`,
and the text report now prints one line per distinct `(field, value)` (the first failing field in the order
role, phase, round) with the accepted set, the agent count and the tokens; `--json` carries
`unattributed.invalidMarkers`. Validation stays strict, so `phase=spec` or `phase=gate-1` is not aliased.
Totals also carry `work` (`input + cacheCreation + output`, which leaves out `cache-read`) beside `total`.

`record-decision <epic> --what … --why … --since <iso>` records a decision an epic's work reached (refused while tracking is off); its cost is the epic's attributed spend in the decision's window, computed when read and never stored (`decisions <epic>` prints them; `spend-analysis --epic` carries the same section). `spend-analysis [--epic <id> | --release <id>]` reads that ledger as a postmortem: token classes kept apart, sub-agents ranked by `work`, tool-call counts, outlier flags with one rule-rendered recommendation each, and a cross-release trend. It never turns tracking on and writes nothing.

A developer-only companion, `set-dev-log on|off` (off by default, needs spend tracking), records per session which
pm features were on and the byte-count composition of each request and response (never any text), read back with
`dev-log`; `overhead` reports what pm itself injects into a session, by surface and by feature.

**Every write has an inverse**, and each prints its plan without `--yes`: `set-spend-tracking off`,
`spend --clear`, `spend --rebuild` (which keeps rows whose transcript Claude Code has since pruned) and
`spend --clear --timeline`.

**Not measured:** Claude Code's background calls, spend before `enabledAt` or while tracking was off,
and (in a release candidate) the orchestrator's spend is attributed to whichever epic is active. No
cost is computed: pm ships no price table, and Claude Code's own cost figures are notional under
subscription auth. See `commands/spend.md`.

</details>

<details>
<summary><code>set-spend-guard</code> / <code>spend-guard</code> / <code>override-spend-guard</code> — When is an epic stuck, and who gets the failure?</summary>

A review loop that cannot converge keeps spending tokens until a person notices. Every accepted
`record-gate-review` now keeps a per-gate round tally on the epic (always, no setting). The **guard** turns
it into limits you choose; **no limit is on by default**.

```bash
node scripts/conductor.mjs set-spend-guard [--epic <id> | --lane <lane>] [--max-failed-rounds <n>] [--tokens <n>] [--token-basis total|work] [--warn-at <pct>] [--unset max-failed-rounds|tokens|warn-at|all]
node scripts/conductor.mjs spend-guard <epicId> [--json] [--no-ingest]
node scripts/conductor.mjs override-spend-guard <epicId> --signal rounds|tokens --escalated-to user|<model> --reason "<why>"
node scripts/conductor.mjs override-spend-guard <epicId> --signal rounds|tokens --revoke --reason "<why>"
```

Limits resolve epic, then lane, then project, field by field. `spend-guard` compares the epic's rounds (the
larger of its recorded fail streak and, with spend tracking on, the distinct `phase=review` rounds the ledger
holds since its last recorded pass) and its attributed tokens (tracking on only) with them. It exits **2**
while the epic is stuck, after printing a STOP that names the escalation target: one model tier above the
resolved `review` model for rounds (or `implement` for tokens), else the user. A STOP is not bypassed by
epic-level autonomy; stop dispatching same-tier retries, hand the target the failure evidence and ask what is
wrong and how to resolve it, then record the decision with `override-spend-guard`. An override is accepted only
while the signal is tripped, must rank at or above the target, and no autonomy grant covers it; `--revoke`
keeps the record. A failed verdict is always recorded, and the STOP follows it on stderr. The brief carries one
`STOP: spend guard —` line for a stuck active epic and the rules block a `## Spend guard` section, only while a
limit is set, and that section follows whether a limit is live after any state-writing verb: archiving or
removing the only epic that held a limit removes it, and un-archiving restores it (a refused call touches
nothing, a failed refresh is a warning naming `write-rules`). Never wire `spend-guard` into a hook: exit 2
is the hook block code.

**The token ceiling's unit.** `--tokens` counts `total` by default, which includes `cache-read`. `set-spend-guard
--token-basis total|work` (with `--unset token-basis`) records the unit at the project, a lane or an epic, and
`work` leaves `cache-read` out. An absent basis reads as `total`, so a ceiling set before this release keeps its
meaning and no migration runs. `spend-guard` always prints the epic's four token classes plus `work` and `total`
beside the token signal (`signals.tokens.basis` and `.breakdown` in `--json`), a `total`-basis ceiling below
10,000,000 is recorded with a one-line note naming `cache-read` and `--token-basis work`, and a tokens override
records the basis its baseline was counted in and is set aside, with a notice, when the epic now counts another.

**Not detected:** repeated failing `certify` runs (bound to the index, not to an epic) and per-test failures.
With tracking off the token ceiling is not checked and every surface says so. See `commands/spend-guard.md`,
`commands/set-spend-guard.md` and `commands/override-spend-guard.md`.

</details>

<details>
<summary><code>recover-created-at</code> — Where did the dates go for epics older than the clock?</summary>

Every epic registered from 0.40.0 on carries `createdAt`, stamped at `pushEpic()` — the single
sink every creation routes through. Epics registered before it carry nothing, and absence there
means **unknown**: no reader substitutes today's date, and none substitutes another field's.

```bash
node scripts/conductor.mjs recover-created-at
```

It takes each dateless epic's `createdAt` from the commit that first introduced that id into
`.conductor/state.json` (dated by the commit's AUTHOR date, so a rebase or amend cannot move it later), reading **local history only** — no network, ever, and the pickaxe is
invoked with an argument vector rather than a shell string because these ids come out of a state
file that may predate today's id validation.

**Absence is a first-class answer.** No git, an untracked state file, a shallow graft point, an id
older than the history this checkout has fetched: each leaves the date absent rather than
fabricating one. That is also why this is a **verb and not a migration body** — a migration runs at
most once per repository, and an operation reading version-control history returns a different
answer per checkout, so a one-shot would freeze the wrong answer permanently in whichever clone had
less history that day. Re-run it after fetching and it recovers the rest. It never overwrites a
date already present, and it repairs nothing else — an epic in a status the engine does not define
is dated like any other and left exactly as it was.

The 0.40.0 upgrade invokes it once. `touchedAt` is deliberately **not** stamped by that pass:
recovering a registration date is a recovery, not a touch, or every epic in every repository would
read "last touched: upgrade day".

</details>

<details>
<summary><code>unconsidered-outcomes</code> — Which archived epics did nobody decide about?</summary>

Every archived epic carries a disposition, but not every disposition was somebody's judgment: an
epic archived before dispositions existed carries an **engine stamp** recording that nobody was
asked. This verb is how you ask which ones those are.

```bash
node scripts/conductor.mjs unconsidered-outcomes
```

Read-only. It prints each such epic with **who stamped it** — the migration and the archive-drift
heal are different histories, and which one you are looking at changes how much of the epic's
story is still recoverable — and the exact `update-epic … --status archived --outcome … --reason
… --no-deferrals` invocation that would record a real one.

**The predicate is two halves and both matter:** an engine stamp *and* an outcome of `unknown`. A
stamp can be evidence-derived — the 0.27.0 migration wrote `delivered` wherever a passing Gate 2
verdict existed — and handing those back would ask an agent to re-derive what the record already
derived correctly. An `unknown` value alone is not enough either, because an epic carrying no
disposition at all also reads `unknown`, and that is a state no archive path produces.

**It offers only the outcomes the archive gate accepts for that epic.** An openspec-lane epic never
reviewed at Gate 2 is not offered `delivered` (gh-189: 12 of 20 entries printed a choice that
exited 1). Each entry's `deliveredBlockedBy` — always present, `[]` when nothing blocks — lists
`{kind, detail, remedy}` per blocking obligation, in the order to run them, Gate 2 before the
handoff; a checkbox source's handoff remedy is the `delivered` archive carrying `--carried-to
<epicId> --reason "<which tasks moved>"`. Recording the blocker re-offers `delivered` on the next call.

Where a record genuinely cannot be reconstructed, `--outcome unreconstructable` says so with its
required reason. The set shrinks only by somebody deciding — never by the engine guessing.

</details>

<details>
<summary><code>verify-specs</code> — Which design documents have no epics?</summary>

An epic can record the **design document** its work was drawn from: `--spec <path>` →
`specPath`, on `add-epic`, `update-epic` and as a `specPath` key in an `add-many` batch. It is
provenance only — nothing reads progress from it and no scan registers epics from it — and it is
deliberately **many-to-one**, which is the concept that was missing. A Tier-2 design enumerating
six implementation chunks produced exactly one epic, because only that chunk also got a plan
file; the other five were found by hand 11 days later, having blocked every release in between.
Scanning a specs directory would not have helped: that yields one epic per document, which closes
when chunk 1 ships.

```bash
node scripts/conductor.mjs verify-specs [--root <path>] [--headers]
```

Prints, for every `.md` file under the root (recursively, minus `README`/`INDEX`/`CONTRIBUTING`),
how many epics claim it and which ones — then the other half of the set difference, the epics
whose `specPath` names a document that is not on disk. Coverage is status-blind: an archived epic
for chunk 1 *is* coverage of chunk 1.

**It is not an `integrity` check, on purpose.** `integrity` reports shapes that cannot be true; a
document with no epic can be true and usually is — a note, a reference, an abandoned sketch.
Filing every one as a finding is the noise that got the plan-freshness warning cut back (wrong 7
times out of 8), so this prints an **inventory** with none of `integrity`'s finding vocabulary,
always exits 0, and stays out of the session brief. An absent root says **no spec root** rather
than reporting zero uncovered — silence and clean must never look the same.

Enumerating what a design implies stays with the agent, which is reading the document anyway;
`add-many` is the atomic fan-out (one write, N chunks, all naming the same `specPath`) and the
engine computes only the difference.

**`--headers` — the epics a document already names.** Most design documents open with a header
that already says which epics they are for (`**Epic:** \`gh-82-…\` · **Relates:** \`…\``).
`verify-specs --headers` reads those headers and prints, for every **uncovered** document, the
ids it names and the `update-epic <id> --spec <path>` line that would attach each one. It
**proposes and never applies** — the same split `triage` uses for asks: mechanical candidate set,
your verdict. A header id that names no epic in the record is reported as a finding, from covered
documents too. The parse is label-agnostic and region-bounded: any `**Anything:**` line in the
leading metadata block opens it, the first blank line ends it, and backtick-quoted tokens
matching the epic-id format are the candidates, each carrying its label verbatim. It exists
because deriving the association from FILENAMES placed 8 of this repository's 10 documents and
structurally could not place the other two — the many-to-one cases `specPath` is for.

</details>

<details>
<summary><code>verify-state</code> — Detect an undetected hand-edit of state.json</summary>

Compares `state.json`'s revision and filesystem mtime against the engine's last recorded write:
the stamp the last `render()` wrote, or the `lastSave` every engine save adds to it, whichever is
later. A hand-edit advances neither, so it fails loudly (non-zero exit) when the file changed at the
same revision as that write, when the revision went backwards, or when it moved past any revision
the engine recorded — mechanical evidence of a hand-edit, which is against the rules (`state.json`
should only change through the engine's own subcommands). Saves by verbs that do not re-render (a
claim, `set-activity-log`) exit 0 and say PROJECT.md may be stale. It cannot see a hand-edit
followed by an engine save, which re-baselines over it; `commands/verify-state.md` lists the rest.

</details>

<details>
<summary><code>render --diff-summary</code> — Mechanically check whether a PROJECT.md diff is epic-relevant</summary>

`node scripts/conductor.mjs render --diff-summary` prints `epic-relevant: yes` or
`epic-relevant: no` to stdout in addition to rendering as usual. Two things change PROJECT.md
on nearly every render even when nothing about the epics themselves changed — the
"Last rendered" timestamp line, and the "Recent detours" table (which rotates as new entries
land, oldest falling off its 8-row window). Eyeballing a raw `git diff PROJECT.md` to decide
whether those are the *only* changes is error-prone; `--diff-summary` normalizes both away and
reports whether anything else differs, so the "safe to discard this diff as noise" call
becomes mechanical instead of a manual read. A PROJECT.md that has never been rendered before
always reports `yes` (there's no baseline to compare against).

</details>

<details>
<summary><code>changesets</code> — List pending CHANGELOG fragment files</summary>

Lists every `.changesets/*.md` fragment as `{ changesets: [{ id, path, body }] }`, sorted by
epic id. Hierarchy children write their changelog entry to `.changesets/<epic-id>.md` instead
of editing `CHANGELOG.md`'s shared `[Unreleased]` section directly — eliminating the merge
conflict that section otherwise guarantees across parallel batches. The orchestrator remains
the sole writer of `CHANGELOG.md`, consolidating pending fragments into it once at release
time, then deleting the consumed fragment files.

</details>

### Discovering a verb's flags

`--help` is per-verb. Name a verb and you get that verb's real flag surface; name none and you
get the verb list.

```bash
node "$ENGINE" update-epic --help
```

```
conductor.mjs update-epic <id> — 31 flags.

  --title <a value>
  --lane <openspec|superpowers|claude-code|decision|external>
  --priority <P0|P1|P2|P3|P?>
  --status <untriaged|queued|active|paused|later|blocked|planned|archived>
  --parent <a value>
  --external-id <a value>
  …
  --wont-do <a reason>

  Accepted on every mutating verb (it belongs to the state write, not to this verb):
  --force  (no value)

  Docs: https://pm-plugin.dev/llms.txt
```

That block is captured output, not a hand-written illustration — an earlier draft of this section composed one from memory and got the flag order wrong, in a section about help that cannot lie.

Every line is **projected from the same declarations the pre-dispatch command-line check
enforces** (see "What a command line may carry" below), so help cannot advertise a flag the
engine refuses — adding a flag grows both in one edit, and a hand-written help table could not
make that promise. The first line names the verb's positional form where it reads one
(`update-epic <id>`). `(no value)` and `(repeatable)` are called
out because they change the shape of a correct invocation: a valueless flag given a value is
refused, and repeating a non-repeatable flag silently keeps only the last one. A flag with a closed set of legal values names them — `--outcome`, `--status`, `--lane`, `--priority`, `--platform` and the rest — so the answer does not live in `scripts/lib/` any more. Flags without a closed set still render `<a value>`; that gap is visible rather than papered over.

A verb that takes no flags **says so** rather than printing an empty list, and it says so only
when the check accepts none, so "takes none" never looks like "nobody declared this yet" and help
never claims a verb refuses a flag it accepts. A mutating verb whose own parser reads no flags
(`set-active`, `log-detour`, `reorder` and the rest) says `no flags of its own` and then lists the
argv-level `--force`.

`add-many` is the one verb whose registry rows are not all flags — its parser takes only
`--from`, and the rest describe keys inside the batch JSON. Its help says both, so a reader does
not conclude the verb is impoverished and go back to the source.

Help never touches state. A `--help` or `-h` **anywhere after the verb** prints that verb's help,
exits 0 and writes nothing — whatever else the line carries, so `remove-epic e2 --bogus --help`
prints help rather than refusing `--bogus`. The one exception is a flag's VALUE position:
`add-epic --id h1 --title --help`<!-- pm:refused help-in-value-position --> is refused (see below), because there the token was data, not a
request. From 0.41.0 through 0.43.0 only the first token after the verb was honoured, and a trailing help
token reached the verb as data: `remove-epic e2 --help` removed `e2`.

**Where the two channels differ.** The installed engine is the authority on what *it* accepts and
is version-exact by construction. [pm-plugin.dev](https://pm-plugin.dev/llms.txt) is authoritative
for procedure, concepts and rationale, and documents the **latest** release — so a flag the site
shows that your engine refuses is a version gap, not a bug. `/pm:changelog` tells you which.
The docs also expose a free, no-auth MCP server at `https://pm-plugin.dev/mcp`.

Every managed repo receives this same routing in its `CLAUDE.md` rules block on `/pm:upgrade`.

### What a command line may carry

> **BREAKING (unreleased).** A command line the engine does not read is refused, not acted on.
> An undeclared flag, a surplus positional (an unquoted multi-word value included), a value given
> to a valueless flag (`remove-epic <id> --cascade true`<!-- pm:refused extra-positional -->, `--force=1`) and, outside the free-text
> verbs, a `--`-leading token that is not a flag (`--Steal`) each exit 1 having written nothing.
> Every one of them used to exit 0: 38 of the 50 verbs accepted an undeclared flag, and
> `add-epic … --title My Title`<!-- pm:refused extra-positional --> stored `My`.

One check, run before dispatch, decides for **every** dispatched verb what its command line may
carry. It reads the same declarations help projects — the verb's flags, how many positionals it
reads, and the argv-level `--force` — and it runs before the banner, the activity snapshot and any
file write, so a refused line creates nothing (`init` included). Its population is the dispatch
table, so a verb added later is bound without anyone extending a list. Help tokens are decided
first, as above.

**An undeclared flag is refused by name**, with what the verb does accept:

```
$ conductor.mjs set-autonomy e1 --levle autonomous
conductor: unknown flag --levle for set-autonomy — it accepts: --level, --preauthorize, --context, --notify, --force
usage: conductor.mjs set-autonomy <id> [flags]
Nothing was written.
```

A shared flag is not an exception: `--session` is declared on the verbs whose save can change an
epic (`add-epic`, `update-epic`, `set-active`, `claim`, `unclaim`, `record-decision`, `set-spend-guard` and
the rest; each verb's `--help` lists it), not on read-only verbs, and `--diff-summary` on `render` only. An `add-many` batch key (`--external-id`) is not a command-line flag either.

**Quote every multi-word value.** A token no declared flag consumed is a positional, and a
positional beyond what the verb reads is refused, naming the first surplus token:

```
$ conductor.mjs add-epic --id t1 --lane claude-code --title My Title
conductor: add-epic takes no positional arguments — 'Title' is an extra argument it does not read. Nothing was written.
  If 'Title' belongs to --title's value, quote the whole value.
```

A free-text verb that reads one text says so (`suggest-lane fix a typo`<!-- pm:refused extra-positional --> →
`suggest-lane reads ONE text argument — quote it.`<!-- pm:engine-message -->), and every free-text verb carries the same
hint when an unquoted word looks like a flag (`log-detour fixed --no-verify usage`<!-- pm:refused unknown-flag --> →
`If '--no-verify' is part of the text, quote the whole value.`). On the four free-text verbs — `triage`, `suggest-lane`,
`log-detour` and `honcho-memory` — a quoted text that begins with `--` but is not shaped like a
flag (`log-detour "--no-verify was used on the hotfix"`) is still text.

**A valueless flag never takes a value**, written either way:

```
$ conductor.mjs remove-epic p --cascade true
conductor: remove-epic takes <id> — 'true' is an extra argument it does not read. Nothing was written.
  --cascade takes no value.
$ conductor.mjs remove-epic p --cascade=true
conductor: --cascade takes no value — '--cascade=true' gives it one, and remove-epic would ignore it. Write --cascade on its own. Nothing was written.
```

**An epic id is positional wherever a verb takes one**, and `--id` in its place is diagnosed with
the line you meant (`remove-epic --id e2`<!-- pm:refused id-as-flag --> → ``write `remove-epic <id> ...`, i.e. `remove-epic e2` ``).

**Order is free.** Positionals and flags may come in any order: the engine hands each verb its
positionals first, its flags in their original relative order, and argv-level flags last. So
`triage --limit 3 "fix the render stamp"` and `claim --steal e1 --session s2` read their
positional, `log-detour fixed it --force` logs `fixed it`, and `set-active --force e2` activates
`e2`.

**`--force` is accepted on every mutating verb and refused on every read-only one**
(`integrity --force`<!-- pm:refused unknown-flag --> → `unknown flag --force for integrity — it accepts no flags`). It belongs to
the guarded state write, not to any verb's parser, which is why `add-epic`, `update-epic` and
`claim` now accept it where their own allowlists refused it. On `honcho-memory` and `purge-logs`,
whose writes never reach the state write, it is accepted and does nothing.

Echoed tokens have their control characters escaped, so a newline inside a token cannot start a
line of the refusal. What stays each verb's own: a MISSING required positional, and a value's
vocabulary (`--verdict maybe`, `set-gate-guard maybe`). The five hook verbs refuse nothing in a
repository that has not run `/pm:init` — see `hooks/README.md`.

### Which verbs mutate the working tree

Reach for a `render` to "just look at" another repo's backlog and you dirty it. There is now a
stated contract, declared in `scripts/lib/verb-effects.mjs` and enforced by the test suite —
completeness against the engine's own dispatch table, plus a real run of every read-only verb
with the whole repo hashed by content **and** mtime before and after. A write added to a verb
that used to be safe fails CI rather than someone else's checkout.

| Effect | Verbs |
|--------|-------|
| **read-only** — safe against a repo you do not own | `activity` · `brief` · `changelog` · `changesets` · `gate-guard` · `integrity` · `lesson-advice` · `list` · `overhead` · `owners` · `plan-hierarchy` · `rules` · `rules-target` · `suggest-lane` · `triage` · `unconsidered-outcomes` · `verify-specs` · `verify-state` · `verify-worktrees` |
| **mutates** — writes `state.json`, `PROJECT.md`, `CLAUDE.md`, or a `.conductor/` log | everything else, including `render`, `snapshot`, `sync`, `commit-nudge`, `upgrade`, `write-rules`, and every `add-`/`update-`/`set-`/`record-` verb |

Want the current state without touching anything? Use **`brief`**, not `render`.

`render` is `mutates` even though it is idempotent when nothing changed: since the `PROJECT.md`
-is-never-clean fix it skips both writes when the content would be identical, but with anything
to render it rewrites `PROJECT.md` and `.conductor/render-stamp.json`. Idempotent-when-nothing-
changed is not read-only.

**A write that changes nothing says so.** Every verb that saves state reports from the save's own
answer instead of printing an unconditional success line, so a re-run that finds the record already
correct tells you it wrote nothing rather than claiming an update. Read "nothing" literally, because
its scope is exact: it means `.conductor/state.json` was not rewritten. Most of these verbs call
`render` afterwards and several rewrite the rules block, either of which can change while state does
not — so such a verb names the state file rather than claiming the invocation did nothing at all. A
verb that genuinely cannot reach a no-op declares that at its call site, and a scan of the shipped
source fails the build on one that neither reports nor declares — the rule binds the write surface,
not a list of verbs someone remembered to update.

A `--read-only` enforcement flag was considered and declined: it would have to be threaded
through or sniffed from argv at every verb — forty of them when that call was made, fifty now,
which is itself the argument — and it asks a caller to trust that the flag was wired up. The CI-time behavioural check gives the same guarantee — a doc that cannot drift —
without shipping anything.

## Skills

Installed to `skills/` on `/pm:init`:

| Skill | Description |
|-------|-------------|
| `conductor` | The full discipline — detour classification, PUSH/POP, the reconcile gate, epic-level autonomy's preflight scan, epic-hierarchy orchestration. Triggers on "what were we working on," "this is broken, fix it first," "park this," "resume." |
| `cross-spec-review` | The release-scope gate: do this release's specs AGREE with each other? Gate 1 and Gate 2 each take one change as their unit and structurally cannot find a contradiction between two of them. Triggers on "cross-spec review," "do the specs agree," "review the specs together." |
| `lessons` | Keeping a repository's PROCESS knowledge where it fires on the situation rather than on recall — the `docs/lessons/` shape, the frontmatter contract, and the capture half. Its `detect:` matchers are what the `lesson-advice` `PreToolUse` hook fires on. pm ships the mechanism, never the corpus. Triggers on "lessons learned," "have we hit this before," "that cost us." |
| `dogfooding` | Routing what the work taught you instead of leaving it in the transcript: a practice you adopted becomes a registered candidate with its evidence attached, and a workaround you invented for tooling friction becomes a filed bug. Triggers on "should this be in the product," "I had to work around," "there's no verb for this." |
| `project-boards` | Drawing the backlog and the release plan as two published boards from `board --json`: the pages, the refresh triggers, the project-named titles, first population ("Derive, then confirm") and what to ask the user. Triggers on "boards," "show the backlog," "release plan." |

## Reporting — pm does not have a house style

You configure verbosity and format deliberately, once, globally — in an **output style**, or as a
**communication contract** in your CLAUDE.md. A plugin re-imposing its own defeats that, so pm's
reporting shapes are split three ways and only one of them is pm's to keep.

| Band | What it is | Follows your contract? |
|---|---|---|
| **Recorded** | `--outcome`/`--reason`, `--no-deferrals`, gate verdicts, `--attribute-commit`, `--notify`, `record-reconcile` | **No** — these are writes to `.conductor/state.json`, not sentences. A communication preference applied to a record is data loss, not brevity. |
| **Parsed** | `hierarchy-child-executor`'s `STATUS/DONE/DECISIONS/CONCERNS`, `merge-conflict-resolver`'s, `reconciler`'s `VERDICT/AMENDMENTS/NOTES` | **No** — a wire format between agents. The orchestrator branches on `STATUS`; a reshaped field name is a report nobody reads back. The prose *inside* a field does follow your contract. |
| **Narrated** | the consolidated end-of-hierarchy report, the end-of-epic autonomy report, the preflight question batch, gate summaries, `/pm:status` narration, `/pm:next`'s recommendation | **Yes.** pm's headings are a default for a user who has configured none — not a style that outranks one. |

Reshaping is always allowed; omitting never is. Where your shape has no slot for something pm
requires — the `notifications[]` read-back, the "are you OK with these?" checkpoint, the deferral
list — pm's instruction is to add a slot, not to drop the element.

**One inheritance detail decides what actually reaches a dispatched child.** A subagent inherits
every level of the CLAUDE.md hierarchy the main conversation loads, `~/.claude/CLAUDE.md`
included; an **output style applies to the main conversation only** and does not reach one. So a
contract that lives only in an output style never arrives at a child executor or the reconciler —
put it in CLAUDE.md if you want the whole hierarchy to honour it.

## What each feature costs

Everything pm injects into a session is re-read on every message, so it is worth knowing what it costs. Run
`overhead` for the numbers on your repository (`overhead --all-features` for the every-opt-in-on case); nothing
below is a promise about yours. Every figure is **bytes/4, an estimate**: the engine has no tokenizer, and the
estimate was checked against real token counts once: one same-model pair (n=1 per arm) measured 13,042 tokens against an estimate of 10,908, so the estimate ran about 16% low, inside the 25% threshold; no variance is known (`docs/measurement/2026-10-overhead-calibration.md`). Measured 2026-10-20 on 0.53.0 (method and the
reasoning for each decision: `docs/measurement/2026-10-feature-switch-audit.md`). This table does not claim that
any of it saves downstream work; `overhead` says so too.

A feature gets a switch only when it costs at least 1,000 estimated tokens per session (a proposal) and is not a
safety or record-integrity rule, or when it is a developer feature that costs tokens itself. Developer features
(spend tracking, the spend guard, the developer session log) are **off by default**; `init` and `upgrade` never
turn them on. Spend tracking adds its own cost, listed below: `set-spend-tracking on`.

| Surface | Feature | Est. cost per session | Switch |
| --- | --- | --- | --- |
| `rules:pm-conductor` | core | ~1,485 tokens | no switch: the detour, reconcile and state-of-record rules |
| `rules:getting-help-with-pm` | core | ~181 tokens | no switch: below the threshold |
| `rules:the-gate-procedure` | core | ~3,328 tokens | no switch: the required gate items are a record-integrity rule |
| `rules:intake` | core | ~834 tokens | no switch: below the threshold after the shrink (it was ~1,006), and held under 900 by a test |
| `rules:reporting` | core | ~714 tokens | no switch: below the threshold, and it forbids dropping a recorded fact |
| `rules:epic-level-autonomy` | core | ~785 tokens, emitted only while a non-archived epic has an autonomy record | no switch: below the threshold, and it holds the safety stops; absent (not switched) while unused |
| `rules:procedures-emitted-on-use` | core | ~75 tokens, measured by `overhead` in a freshly initialised repo (not by `overhead --all-features`, which counts the sections it stands in for) | no switch: below the threshold; it points at the autonomy and release-candidate procedures while those sections are not in use |
| `rules:execution-profile` | core | ~607 tokens | no switch: below the threshold |
| `rules:release-candidate` | core | ~294 tokens, emitted only while a release has no delivered marker | no switch: below the threshold; absent (not switched) while no release is open |
| `rules:mission` | core | at most ~70 tokens (280 bytes), emitted only while a mission is recorded | no switch: it is recorded data, not a feature, and it is the line that bounds autonomous work |
| `rules:initiatives` | core | at most ~70 tokens (280 bytes cap; 254 measured, 255 with its separator), emitted only while an initiative is open | no switch: it is recorded data, not a feature, and it carries the challenge-once rule |
| `rules:mission-non-goals` | core | at most ~50 tokens (200 bytes cap, cut with an ellipsis), emitted only while the mission has an active non-goal | no switch: it is recorded data, and it is the one line that says what the mission will not do |
| `rules:boards` | boards | at most ~70 tokens (280 bytes; ~60 measured) | `set-boards off`, on by default |
| `brief:boards` | boards | at most ~40 tokens (one line of at most 160 bytes; ~34 measured), counted out of `brief` | `set-boards off`, on by default |
| `rules:feedback` | core | ~194 tokens | no switch: below the threshold |
| `rules:re-read-the-source-before-an-epic-becomes-the-work` | core | ~411 tokens | no switch: below the threshold |
| `brief` | core | ~339 to ~2,061 tokens (grows with the record, capped at 16,384 bytes) | no switch: its size is the rules-block budget's to bound |
| `snapshot` | core | not injected (written to `.conductor/brief.txt` on PreCompact) | no switch |
| `hook:gate-guard` | core | ~139 tokens, only when it blocks | no switch: a mechanical safety block |
| `hook:commit-nudge` | core | not measured; only after a commit | no switch |
| `hook:lesson-advice` | core | ~125 tokens for pm's longest lesson, only on a match | no switch |
| `rules:github-issue-sync` | tracker | ~1,378 tokens | `set-tracker` (0 with no tracker) |
| `rules:secondary-tracker-sync` | tracker | ~1,399 tokens per secondary tracker | `set-tracker` |
| `rules:sync-after-completing-tracker-linked-work` | tracker | ~116 tokens | `set-tracker` |
| `rules:spend-tracking` | spendTracking | ~220 tokens | `set-spend-tracking on`, off by default |
| `spend-marker` | spendTracking | ~15 tokens per dispatched sub-agent, while tracking is on | `set-spend-tracking on`, off by default |
| `rules:spend-guard` | spendGuard | ~202 tokens | `set-spend-guard --max-failed-rounds <n>`, off until a limit is set |
| `listing:*` | listings | ~1,923 tokens for the 41 command, skill and agent descriptions | no switch: the host reads the plugin's files, the engine cannot hide them |

The project boards (`rules:boards`, `brief:boards`) are the one **default-on** switch: an absent setting reads as on, `init` never writes it,
`set-boards off` records it and `set-boards on` removes it again. `board --json` is a read and works whichever way the switch is set.
`set-project --name "<name>" --key <KEY>` records the project name and the two- or three-letter key the boards show on every epic (`PM-256`); it writes
`state.json` only, so it adds no always-loaded bytes, and `--unset name|key` removes either.

Features that inject nothing of their own: `reviewMode` (`set-review-mode`), `laneRouting` (`set-lane-routing`),
`activityLog` (`set-activity-log`) and the developer session log (`set-dev-log on`, off by default, needs spend
tracking).

## Guard & Automation

<details>
<summary>View hooks and agents</summary>

**Hooks** (`hooks/hooks.json`) — dormant until `/pm:init` runs in a project:

| Hook | Purpose |
|------|---------|
| SessionStart (startup / resume / **compact**) | Injects the briefing via `additionalContext` — the index comes back the moment context is summarized away. |
| PreCompact | Calls `snapshot` (`render` + `.conductor/brief.txt`) right before the context window collapses. |
| PostToolUse and PostToolUseFailure (every `Bash` call, succeeded or failed) | Calls `commit-nudge`. It OBSERVES the repository rather than reading the command text: it keeps an observation record (`.conductor/commit-observe.json`, git-ignored) holding a **reflog anchor** — the byte size of HEAD's reflog and its last line, stored as bytes (`anchor.lineBase64`), since a reflog is not guaranteed to be UTF-8 — and the set of shas it has already reported. Each run reports every `commit…` reflog entry after the anchor, oldest first, whatever happened to HEAD afterwards, so `-m`, `-am`, `-F`, an editor commit, a commit inside a script, a commit followed by a `checkout`, several commits in one call and a commit inside a call that then failed are all noticed, while a command that merely *mentions* `git commit`, a rejected commit, a commit in another repo and a plain `checkout`/`reset` are silent. A commit reachable from no branch (rewritten by `pull --rebase`, reset away) is named as rewritten or abandoned and gets no row and no attribution command. Every report says the commits **landed since the last observation — this call, another terminal, or a parallel call**; the hook cannot tell which. The observation runs under an O_EXCL lock broken on **liveness**: at once when its holder is confirmed dead, after 10 s when liveness cannot be confirmed, never for age alone while the holder is confirmed alive (a 10-minute pid-reuse backstop aside); a run that cannot take it within 200 ms skips and the next run reports. Then it nudges a state update, and auto-detects an unlogged minimal detour from commit shape (only while an epic is active, and never for a commit touching that epic's own artifacts or only pm's own generated files, compared from the conductor root). A wrong automatic row is corrected with `retract-detour`. An amend replaces: the replaced commit's row is retracted and, where it is attributed, the `update-epic <id> --withdraw-commit` to run first is printed. On an **observed** commit it also prints the attribution command for every **candidate** — the detour epic and each paused epic while a detour is live, otherwise the active epic — one runnable `update-epic <id> --attribute-commit <sha>…` each, stating that choosing is the agent's, so the per-commit attribution obligation is prompted while it is still actionable rather than only checked at the archive gate. The prompt is louder while a lone candidate's `attributedCommits` is still empty and one line thereafter, and it is absent where the engine would be guessing: no candidate, an epic with no attribution array, or an unobserved commit. It never writes an attribution itself. A commit whose changed paths are only `.conductor/**`, `PROJECT.md` and/or a change moved into its archived directory is reported as "pm bookkeeping — needs no attribution" with no command, and where neither the subject nor the paths name the single candidate epic the nudge says the engine cannot tell whether the commit is that epic's work. |
| PreToolUse (gate-guard) | Hard-blocks `Edit`/`Write`/`NotebookEdit` while the active epic owes a reconcile — on by default, unconditional for that case. Matched for `Bash` too, where it blocks only a member of a closed, documented list of write shapes (a redirection to a file, an in-place stream editor, `tee`, a copier, `git apply`, destroying the conductor record) and passes everything else; the list is incomplete by construction and the block says so. Also blocks while `.conductor/state.json` exists but cannot be read, because whether a reconcile is owed is then unknown — with one carve-out that keeps the remedies runnable: an affirmed `Bash` call carrying command text is allowed whatever its shape. |
| PreToolUse (lesson advisor) | Calls `lesson-advice` on `Bash`/`Edit`/`Write`/`NotebookEdit`. Matches the pending tool call against every `docs/lessons/*.md` entry that declares a `detect:` matcher in its frontmatter, and injects that lesson's `rule` **before** the mistake. **Advisory only — it never blocks and always exits 0**, which is why it is a separate entry from the gate guard. Silent in a project with no `docs/lessons/`, and dormant until `/pm:init`. Precision is the constraint, not coverage: a lesson that cannot be matched with near-certainty carries no `detect:` and stays retrieval-only, and only the command's **first line** is matched, so a heredoc body or an `echo` that merely names a command is data rather than a trigger. Adding a matcher is a frontmatter edit, never a code change. A matcher that cannot work (not a JSON object, an unknown key, a regex that does not compile or repeats a group whose whole body is one repeated atom, like `(a+)+`) is rejected rather than guessed at. Each regex gets its own 50 ms budget and the whole regex phase at most 1 s, so a pathological matcher costs its own advice, never the tool call's time or another lesson's advice. The hook itself stays silent about a rejected matcher; the SessionStart briefing reports it instead: `⚠ N lesson matcher(s) rejected — the lesson-advice hook never fires it/them; fix the detect: in docs/lessons/:` then `- <file>: <reason>` for up to five and `(+N more in docs/lessons/)` past that, printed only when N is above zero (`PROJECT.md` and the PreCompact snapshot do not carry it). |

**Tool currency.** `pm` and `superpowers` are plugins that update themselves, but **OpenSpec is a
CLI you upgrade by hand**, and `openspec update`, which regenerates the per-project skills the whole
OpenSpec lane runs on, is a *separate* manual per-project step.

pm 0.58 and later support **OpenSpec 2.x only**. There is no 1.x compatibility: pm no longer compares
the installed CLI against the version stamped in a project's generated skills, and the drift line, its
`--dry-run` nudge, and the hold-while-a-change-is-open wording are gone. What is left is one line:

- **A support line, only when the installed major is below 2.** The session brief and `/pm:upgrade`
  print it, from one shared emitter so the two cannot disagree: it names the installed version and
  says pm needs OpenSpec 2.x. A major of 2 or higher, no `openspec` on `PATH`, an unreadable version,
  or a repo without an `openspec/` directory prints nothing: *cannot tell* is never reported as
  stale or as current, and a repo without `openspec/` spawns no process at all.
- **pm's engine never runs `openspec update`.** It emits the instruction and whoever reads it, agent
  or human, runs the command; pm instructs, it does not integrate. That is a property of the engine,
  not a permission boundary, so an agent reading a nudge may run the update itself. A source scan in
  the test suite fails the build if any engine file passes the `openspec` binary an argv beyond the
  read-only pair it pins.
- **pm's own clause lives in the managed block, never in a generated file.** In a repo with `openspec/`,
  the managed rules block carries an `## OpenSpec addenda` section (a few hundred bytes: the archive
  clause plus a guardrail bullet for each of the `openspec-onboard`, `openspec-verify-change` and
  `openspec-bulk-archive-change` skills, each worded "if the skill is installed"; 0 bytes without
  `openspec/`). `openspec update` replaces the built-in `openspec-*` skill folders wholesale, so pm
  never edits them. The brief and `/pm:upgrade` report `OpenSpec addenda MISSING` when the block lacks
  the section; that check reads only the managed block, and the engine never writes a generated file.
  The RESIDUAL detector that scanned generated files for pm text is gone with the drift check.
- **Spawned `openspec` commands run with telemetry and update checks off.** The engine's two spawns
  (`--version` and `validate <id> --strict`) set `OPENSPEC_TELEMETRY=0`, `DO_NOT_TRACK=1` and
  `OPENSPEC_NO_UPDATE_CHECK=1` over whatever environment they inherit. Commands an agent runs itself
  are outside the engine and are **not** covered: run without those variables, OpenSpec 2.x posts
  telemetry to its endpoint. pm's guidance deliberately carries no environment prefix for them, so set
  the variables in your shell if you want them off there too.

**Agents** (`agents/`) — dispatched by name, run in a clean context:

| Agent | Purpose |
|-------|---------|
| `reconciler` | Fresh-context re-validation of a paused epic against what a detour actually shipped, at the reconcile gate. |
| `hierarchy-child-executor` | Executes one child epic from a hierarchy batch, front-loaded with its autonomy grant, in its own worktree. |
| `merge-conflict-resolver` | Second rung of the tiered conflict-resolution ladder — resolves a worktree-merge conflict after a normal `git merge` fails. |

</details>

<details>
<summary>Troubleshooting — a damaged <code>state.json</code>, a refused rules-block write, a held lock</summary>

pm refuses rather than guesses when a file it depends on cannot be read. Three exit codes tell
you who fixes what: **1** — the command line was wrong; **9** — another writer got there first or
holds the lock, so retry; **11** — a file is in a state the engine will not guess about, and a
human fixes the file. The message always names the file.

**A conflicted or damaged `.conductor/state.json` — exit 11.** After a merge leaves conflict
markers, or the file is truncated or the wrong shape, every verb that reads state refuses and
writes nothing; `--force` does not override it. Before this, such a file loaded as an empty
record: `add-epic` over a conflicted three-epic file exited 0 and left only the new epic. Now:

```text
conductor: .conductor/state.json cannot be read — it does not parse as JSON (Unexpected token '<', "<<<<<<< HE"... is not valid JSON). Nothing was written.
  If a merge left conflict markers:  git checkout --ours .conductor/state.json   (or --theirs)
  If the markers were committed:     git show <good-rev>:.conductor/state.json > .conductor/state.json
  To discard local damage:           git restore .conductor/state.json
  Never committed (git has no copy): mv .conductor/state.json .conductor/state.json.damaged
                                     then /pm:init   (the damaged bytes are kept beside it)
  Then re-run the command.
```

Meanwhile the hooks never write over it. `gate-guard` **blocks `Edit`/`Write`/`NotebookEdit`**
(exit 2) until the file is fixed. The hook is matched for `Bash` too, so what keeps the remedies
runnable is an explicit carve-out rather than a gap: over an unreadable record an affirmed `Bash`
call carrying command text is allowed whatever its shape, because one remedy above redirects into
the record itself. Run the remedy from the shell. `brief` starts the session with only this warning in place of a briefing; `snapshot` writes
nothing and exits 11 (never 2, which would block compaction); `commit-nudge`, when a commit has
landed, writes nothing, the observation record included, and exits 2 on `PostToolUse` and `PostToolUseFailure` alike — the commit is reported by the first run after the file is repaired (with no commit it exits 0 without reading state), which shows the message to the agent. `verify-state` never loads
the file, and `activity` reports the revision and whether the log is on as unknown. An absent
`state.json` is still plain dormancy.

**A refused rules-block write — exit 11.** pm finds its block in `CLAUDE.md` (or `AGENTS.md` /
`HERMES.md`) by whole marker lines. An orphan BEGIN or END line, or two blocks, is refused with
every marker's line number and the rules file untouched:

```text
conductor: refused to write the pm rules block into CLAUDE.md — its marker lines are not exactly one BEGIN line followed by one END line, so which text is managed cannot be known:
  line 3: BEGIN
  line 379: END
  line 381: BEGIN
  line 757: END
  Delete the stray marker line(s) from the shell, highest line number first, e.g.:
    sed -i.bak '<N>d' CLAUDE.md
  (a whole managed block is safe to delete; hand-written text between markers is yours to keep).
  The rules file, and every write this command makes after it, were NOT made. After fixing the markers, run `write-rules` and then `render` (or /pm:status) to complete it.
```

`init` and `upgrade` detect this before their first write and write nothing (their message ends
`Nothing was written. After fixing the markers, re-run the command.`). `write-rules`,
`set-tracker` and `set-review-mode` detect it at the block write, after their state save — so fix
the markers, then run `write-rules` and `render`.

**A held lock — exit 9.** Saves to `state.json` are serialised by `.conductor/state.json.lock`. A
save waits up to 2 s for a live holder, then refuses (machine-specific values shown as `<…>`):

```text
conductor: state.json is locked at .conductor/state.json.lock (pid <pid> on host <host> since <time>) and was not released within 2000 ms; nothing was written (read revision <n>). A lock older than 30 s is broken automatically by the next save; if no pm command is running, remove it with `rm .conductor/state.json.lock` and re-run the command.
```

A lock older than 30 s, or one whose holder is confirmed dead on this host and in this pid namespace, is broken by the next
save without being asked, so a killed session never holds it forever.

</details>

## Workflow

```
/pm:init  →  /pm:status  →  /pm:next  →  (build the epic in its own lane)  →  /pm:sync
                 ↑                              │
                 └────── /pm:detour ────────────┤
                         (minimal: fix→commit→push→log, resume)
                         (substantial: PUSH → build detour → /pm:resume → RECONCILE GATE → POP)
```

Multi-epic batches: `plan-hierarchy --parent <id>` → dispatch each child (worktree-isolated) →
merge sequentially → orchestrator applies all state transitions as sole writer →
`verify-worktrees` for hygiene.

## Project Structure

```
your-project/
├── .conductor/
│   ├── state.json           # state of record — epics, detour stack, links, autonomy grants
│   ├── detours.log          # append-only trail: timestamp · SHA · kind · epic · note
│                             # — kinds: MINIMAL (log-detour), DETOUR-COMMIT and AUTO-DETOUR (the
│                             #   commit hook), RETRACTED (retract-detour, or an amend: hides that
│                             #   commit's automatic rows from PROJECT.md; nothing is removed)
│                             # — one row per commit: a SHA already logged under a kind, at any
│                             #   abbreviation length, is not given a second row, and a commit
│                             #   touching only pm's own generated files is bookkeeping, not
│                             #   detour work. MINIMAL rows are exempt — they record what you
│                             #   declared, not what git saw — and are not retractable.
│   ├── commit-observe.json  # the commit hook's reflog anchor + reported shas (git-ignored,
│                             #   commit-observe.json*, which covers its .lock)
│   ├── honcho-memories.log  # ready-to-copy Honcho memory lines, timestamped
│   ├── state.json.lock      # held only for the milliseconds of one save; .lock.break while a
│                             #   stale one is broken. Git-ignored (state.json.lock*), as is a
│                             #   save's state.json.tmp-* left by a save killed mid-write
│   └── session-claim.json   # the repo claim marker (git-ignored, session-claim.json*)
├── CLAUDE.md                # managed rules block (idempotent; delete to opt out)
│                             # — AGENTS.md instead, on a platform that reads that file (see
│                             #   Supported Platforms below); pm targets whichever file the
│                             #   declared platform actually resolves first
└── PROJECT.md               # generated view — never hand-edited

pm/ (this repo)
├── .claude-plugin/plugin.json   manifest
├── CHANGELOG.md                 release history (Keep a Changelog + SemVer)
├── commands/                    /pm:init /pm:status /pm:next /pm:detour /pm:resume /pm:sync
│                                 /pm:epic /pm:hierarchy /pm:tracker /pm:feedback /pm:lane-routing
│                                 /pm:review-mode /pm:profile /pm:gate-guard /pm:changelog /pm:upgrade
│                                 /pm:verify-state /pm:verify-worktrees /pm:verify-specs /pm:boards
├── skills/conductor/SKILL.md    the discipline
├── agents/                      reconciler.md · hierarchy-child-executor.md · merge-conflict-resolver.md
├── hooks/hooks.json             SessionStart · PreCompact · PostToolUse · PostToolUseFailure · PreToolUse
└── scripts/conductor.mjs        the engine (zero dependencies)
```

## Development

See [CONTRIBUTING.md](CONTRIBUTING.md) for the dev/main branch workflow, PR requirements, and
CI gate. See [CHANGELOG.md](CHANGELOG.md) for version history.

**Contributing to pm itself requires one-time setup that pm's own users do not need.** This
repository is managed by the plugin it ships, so pm's hooks would otherwise run the *installed*
engine against your *checkout* — rewriting the tracked `PROJECT.md` with output a release out of
date, on every commit. Export `PM_ENGINE_DELEGATION` naming your checkout, in your shell profile:

```sh
export PM_ENGINE_DELEGATION="$HOME/path/to/your/pm/checkout"
```

It lives outside the repository because a plugin cannot write your shell profile — which is
precisely what makes it a trustworthy authorization. Full explanation, and how to verify it took,
in [CONTRIBUTING.md](CONTRIBUTING.md#developing-pm-with-pm-required-one-time-setup).

**If you are a pm *user*, there is nothing here for you to configure.** Unset is the default and
the correct state; the installed plugin runs its own engine, as it should.

**Which repository did that command just write?** The engine resolves everything it touches —
`.conductor/`, `PROJECT.md`, the managed rules block — from `CLAUDE_PROJECT_DIR` when that
variable is set, falling back to the working directory. That is deliberate and is how a session
targets a sibling repo's conductor. But when the variable resolves to a *different* directory
than your cwd and your cwd has a `.conductor/` of its own, every invocation now warns on stderr
and names both repositories, so a redirected write never looks like a local one. It is a warning,
never a refusal, and nothing silences it — not `PM_QUIET_ENGINE_BANNER`, and not the presence of
`CLAUDE_PROJECT_DIR` itself. Running the engine from a subdirectory, or pointing it at a project
from a directory with no conductor, stays silent.

## Roadmap

Tracked in this repo's own conductor backlog (`PROJECT.md`) rather than a separate board —
`pm` manages its own development. Notable planned items: multi-platform agent support
(Codex, Gemini CLI, Grok Build, generic `AGENTS.md`), an AI feedback loop closing the
`/pm:feedback` ↔ issue-sync cycle, and portfolio-level architecture-consistency scanning
across the backlog.

## Star History

<a href="https://www.star-history.com/?type=date&repos=cfdude%2Fpm">
 <picture>
   <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/chart?repos=cfdude/pm&type=date&theme=dark&legend=top-left&sealed_token=4X1EU7rFhQQ8LKD7ppmOfK_dPmH8T8SNBGsbYUd4JUTNhwsa5mHKztQ4ZyOphe1HW_6iQUMa2W3RKvMEbEINz3tBrF8nZ-cAWbQ-JSz8e3lzxtD6QhN2Af29fc8SGZ0GqkDS4zzknNFpzybw2u1a7RXnzd6MDT2_jEL_jLqP9TaCsNOhQ_iUbXvoLvW9" />
   <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/chart?repos=cfdude/pm&type=date&legend=top-left&sealed_token=4X1EU7rFhQQ8LKD7ppmOfK_dPmH8T8SNBGsbYUd4JUTNhwsa5mHKztQ4ZyOphe1HW_6iQUMa2W3RKvMEbEINz3tBrF8nZ-cAWbQ-JSz8e3lzxtD6QhN2Af29fc8SGZ0GqkDS4zzknNFpzybw2u1a7RXnzd6MDT2_jEL_jLqP9TaCsNOhQ_iUbXvoLvW9" />
   <img alt="Star History Chart" src="https://api.star-history.com/chart?repos=cfdude/pm&type=date&legend=top-left&sealed_token=4X1EU7rFhQQ8LKD7ppmOfK_dPmH8T8SNBGsbYUd4JUTNhwsa5mHKztQ4ZyOphe1HW_6iQUMa2W3RKvMEbEINz3tBrF8nZ-cAWbQ-JSz8e3lzxtD6QhN2Af29fc8SGZ0GqkDS4zzknNFpzybw2u1a7RXnzd6MDT2_jEL_jLqP9TaCsNOhQ_iUbXvoLvW9" />
 </picture>
</a>

## License

MIT © Rob Sherman
