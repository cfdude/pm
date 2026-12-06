---
description: Show the current conductor briefing — active epic, detour stack, next up
allowed-tools: Bash, Read
---

Show where the project stands.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" render
```
(If `${CLAUDE_PLUGIN_ROOT}` is empty:
`ENGINE="${CLAUDE_PLUGIN_ROOT:+$CLAUDE_PLUGIN_ROOT/scripts/conductor.mjs}"; [ -f "$ENGINE" ] || ENGINE=$(ls -t ~/.claude/plugins/cache/*/pm/*/scripts/conductor.mjs 2>/dev/null | head -1); node "$ENGINE" render`)

Then read the output `render` just printed, AND read `PROJECT.md`, and summarize both for the
user. The `render` output can carry a block that `PROJECT.md` never does (**SPEC DELTAS ABSENT FROM
THE MAIN SPECS**, below): it depends on git's index rather than on the record, so it is printed, not
written into a tracked file. Reading only `PROJECT.md` misses it. **The shape below is a default, not a house
style** — if the user has an output style or a communication contract in their CLAUDE.md, render
this summary in THAT shape. What must survive the reshaping is the CONTENT and the ordering
constraint, not the headings: reshape freely, drop nothing.
- the **active** epic and its live story progress,
- the **detour stack** (what's paused and why), flagging any ⚠ reconcile-on-resume,
- the **next-up** queue by priority — reading the **effective** priority where the Priority
  column shows `P2 → P1` (P2 on merit, sorting as P1 because a P1 depends on it),
- **DEPENDENCY WARNINGS**, if any — an epic that cannot be started, what it waits on, and that
  dependency's status. Report these BEFORE the queue: an epic named on the left of one of them
  is not workable however high its priority, and the decision it forces (pull the dependency
  forward, or descope the epic waiting on it) is the point. A `blocked` epic with no
  `depends-on` link is listed here too — `blocked` otherwise records nothing about what it
  waits on.
- **UNGATED ARCHIVES**, if any — epics archived with no Gate 2 review from anyone. This is a
  standing condition rather than an episode: it is recomputed from `state.json` at every
  composition and never consumed, so every session sees it until a real passing verdict
  supersedes it. A notice that was consumed on delivery would report the condition to one session
  and hide it from every session after.
- **WITHDRAWN GATE 2 ARCHIVES**, if any — the same standing condition's other kind: archived
  openspec-lane epics whose Gate 2 verdict was withdrawn (`update-epic --withdraw-gate-review`) and
  not recorded again. Its own heading, never under UNGATED ARCHIVES, because "no review" is false of
  a review that was recorded and taken back; each entry quotes the withdrawal reason, and says so
  where the epic was archived ungated before the withdrawn review. Cleared the same way: record a
  real verdict.
- **SPEC DELTAS ABSENT FROM THE MAIN SPECS**, if any — read from the `render` OUTPUT, never from
  `PROJECT.md`: a `delivered` openspec epic whose archived change's spec deltas the main specs in
  git's index do not hold (an ADDED/MODIFIED/RENAMED-`TO` header missing, or a REMOVED/RENAMED-`FROM`
  header still there). The same set `integrity`'s `delivered-epic-spec-deltas-absent` reports, and
  the SessionStart briefing carries it under the same heading. A standing condition: it clears only
  when the index holds what the deltas require. Run `integrity` for each finding's remedy.
- **HANDOFFS**, from both ends — the epic that carried work out and the epic that inherited it.
  A relationship visible from one side only is how a remainder disappears.
- each **release**'s `N epics, M deferred`.

Story counts are derived live from each change's `tasks.md` — the one in the change's directory (`changeRoot` from `openspec status --change <id> --json`; by default `openspec/changes/<id>/`) while
the change is in flight, and its archived copy once the `openspec-archive-change` skill
has moved it — if they look stale, the tasks.md checkboxes are the source of truth, not the index.

**What counts as a task.** The counter (`epic-progress`) reads a `tasks.md` the way OpenSpec 2.1.0 does, so pm and
`openspec archive` agree on the total: a list item under `-`, `*`, `+`, `1.` or `1)`, holding one box
(`[ ]`, `[x]`, `[X]`, `[~]`, `[]`), counts as a task, and **only `x` or `X` is done**; any other marker,
including `[~]`, reads as open. A wrapped task counts once, and the `<!-- pm:lifecycle -->` exclusion is
unchanged.

**Progress is the UNION of two parts, and an archived change is still read.** An epic's count sums
its inline **stories** (a story recorded `--wont-do` leaves both sides of the ratio) and its
**checkbox source** — its plan file, or for an openspec-lane epic the change's `tasks.md`. Neither
hides the other: adding a story to an epic that has a `tasks.md` no longer makes the tasks unread,
and the ratio then counts `items`. Once the `openspec-archive-change` skill has moved the change's directory, the
checkbox source is the ARCHIVED `tasks.md` (in its archived directory, by default `openspec/changes/archive/<YYYY-MM-DD>-<id>/`; the
latest date winning where one id was archived twice) — for every epic, not only a backfilled one —
so an archived epic renders its real counts instead of `0/0`, and the archive gate's handoff demand
reads the same count. A missing `tasks.md` or plan still warns while the epic is not archived, whether
or not it has stories.

**Progress excludes lifecycle bookkeeping.** A task carrying the literal marker
`<!-- pm:lifecycle -->` on its own line is bookkeeping about the change's own lifecycle rather
than its work, and is excluded from the count — it renders as `· N lifecycle` beside the ratio,
or `0/0 · N lifecycle` where every task is excluded. The archive task always qualifies: it
cannot be ticked before the thing that ticks it, so it used to render as outstanding work
forever and would now demand a handoff at archive time.

## What pm costs every session — the two `conductor:` lines at the end of `render`

`render` ends with two lines on stdout (not under `--diff-summary`): the first, starting "conductor: rules
block", gives the managed block as it sits on disk in bytes and estimated tokens; the second, starting
"conductor: SessionStart brief", gives what the SessionStart hook will send. Tokens are bytes/4, an estimate. The block is paid by every session and every dispatched agent. The
brief is capped at 16384 bytes: over it, the hook shortens its long lists (RELEASES, DISPOSITIONS, GATE
REVIEWS, HANDOFFS, EPIC LINKS), each ending in a `(+N more — see PROJECT.md ...)` line, adds a
`[pm brief: ...]` marker, and keeps every warning and obligation block whole; this line says `N of M bytes
sent ... long lists shortened`. If the warnings and obligations alone exceed the cap they are sent anyway and
this line says `OVER`. The full brief is in PROJECT.md's "Briefing" section, which is never capped. Report both lines when you summarize. `rules --sections` prints
the block's per-section sizes, ranked, for deciding what is worth its bytes.

## Is this PROJECT.md diff worth reading — `render --diff-summary`

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" render --diff-summary
```

Renders exactly as above, and additionally prints `epic-relevant: yes` or `epic-relevant: no` to
stdout. It is a switch, not a value-bearing flag. It is declared on `render` alone: every other
verb refuses it before running (`set-active e2 --diff-summary`<!-- pm:refused unknown-flag --> used to print
`epic-relevant: yes` too, because the shared renderer read it off the command line).

Two things move in `PROJECT.md` on nearly every render with nothing about the epics having
changed: the `> Last rendered:` stamp, and the "Recent detours" table, which rotates as entries
land and the oldest falls off its eight-row window. Deciding by eye whether a `git diff
PROJECT.md` is *only* those two is a judgment that is wrong occasionally and silently.
`--diff-summary` normalizes both away and compares what is left, so "safe to discard this diff as
noise" is answered mechanically instead of by reading. A `PROJECT.md` that has never been
rendered reports `yes`: there is no baseline, and reporting `no` would call a diff noise without
having seen one.

**`epic-relevant: no` is a claim about the DIFF, not about whether the file was written.** The
two comparisons are deliberately not the same one: `--diff-summary` normalizes the detours table
away, and the skip-the-rewrite check a step later normalizes only the stamp. So a render whose
only change is a rotated detour row prints `epic-relevant: no` **and** rewrites `PROJECT.md` in
the same invocation — the row belongs in the file, it is just not a reason to read the diff.
Reading `no` as "nothing was written" is how a modified `PROJECT.md` gets committed as an
unrelated stray hunk, or left dirty under a `git status` check that expected a clean tree.

## Auditing the record itself

`integrity` is a READ-ONLY audit of the conductor's own record — shapes that cannot be true: an
archived epic with nothing ticked, one change registered under two lanes, a gate verdict that
does not reach the commits it cites, a gate recorded as bookkeeping rather than review, a
`delivered` epic that attributed no commits, an archived openspec-lane epic with a passing Gate 2
and no Gate 1, an epic archived with an `ungated` Gate 2, an epic the archive-drift heal flipped
that reads `outcome: unknown` while carrying a passing Gate 2, an epic sitting in a status the
engine does not define, a dangling epic reference, an archive directory no epic corresponds to, a
recorded commit sha this repository can no longer resolve, two epics holding one tracker item
(`tracker-item-held-by-two-epics`, the pre-0.50.0 duplicates the writers now refuse; it names both
holders and `update-epic <one> --clear external-url`), a change present BOTH live and under
`archive/` with identical content (`archived-change-also-live`: upstream `openspec archive` copied
instead of moving, cfdude/pm#215; the remedy is `git rm -r` of the live copy, and a live change that
differs from its archived namesake is a re-proposal and is not reported), a FAILING gate verdict
recorded after the epic's merge (`late-failing-gate-review`: an audit of merged work is a real review,
not bookkeeping, and `gate-recorded-as-bookkeeping` no longer reports it), an epic whose Gate 1
verdict reads stale (`gate-1-verdict-stale`: a reviewed spec artifact was amended after the review —
the artifact-digest staleness behind the gate table's `⚠ stale`, listing the changed files and `record-gate-review <id> --gate 1
…` to re-record; reported, never refused), an archived epic recorded
`delivered` that no longer meets what `delivered` requires
(`archived-delivered-fails-delivered-obligation`: a Gate 2 flipped to fail after the archive, the heal
re-archiving a changed epic, a stripped `carriedTo`, tasks that changed on disk; epics whose Gate 2 is
withdrawn or `ungated` are left to their own checks), an epic still open in a release that
has already delivered, an epic another epic declares it supersedes that never ended, a `delivered`
openspec epic whose archived spec deltas never reached the main specs
(`delivered-epic-spec-deltas-absent`, below), and a
`github-issues` tracker whose recorded repo is not `owner/name` or `HOST/owner/name`
(`tracker-repo-not-a-github-repository` — such a repo, saved before `set-tracker` refused the
shape, gets no `gh` listing step, and the finding prints the re-record that restores it; for a
secondary, its `--remove` first). It
reports every check with its count, including the ones that found nothing, so a check that
measured nothing is visibly a check that ran.

`delivered-release-epic-left-open` is the one that catches a release closing out. A release
carrying the **delivered marker** (`release <id> --deliver`, below) is delivered, full stop: every
non-archived member not in its `deferred[]` is reported, `active` or not. A release with NO marker
keeps the older member-derived reading — at least one member carrying a `delivered` disposition, and
none `active` or `paused`, so a staged release in flight stays silent — and that finding says it is a
guess and prints `release <id> --deliver` as the way to replace the guess with the fact. Anything left non-terminal that the release's own `deferred[]` does not
name is reported: the record says neither that it shipped nor that it was cut. That is #137,
where 0.27.0 shipped with all twenty of its member epics still `queued` and `next` then
recommended two P0s that had shipped hours earlier. The finding offers two alternatives, each
clearing it on its own — archive it as shipped, or `release <id> --defer <epicId> --reason "<why>"`.
The archive alternative consults what `delivered` requires of that member and names it FIRST: an
openspec member with no passing Gate 2 gets the Gate 2 re-record (with its range) before the
archive, and a checkbox source (an OpenSpec `tasks.md` or a plan) with open tasks gets an archive
carrying the handoff — tick the tasks, or record where they went with
`update-epic <id> --status archived --outcome delivered --carried-to <epicId> --reason "<which tasks moved>" --no-deferrals`.
Before this, the printed archive was refused by the gate it was meant to satisfy.

`delivered-epic-spec-deltas-absent` is the one that reads git's INDEX. For every `delivered`
openspec-lane epic whose change sits in its archived directory (where the `openspec-archive-change` skill moved it), it reads each delta
`specs/<capability>/spec.md` there and checks the main spec `openspec/specs/<capability>/spec.md`:
every ADDED and MODIFIED requirement header, and each RENAMED `TO`, must be under its
`## Requirements`; every REMOVED header, and each RENAMED `FROM`, must not be. Headers only, never
bodies — a later legitimate amendment changes a body, and a check that fired on routine work would be
ignored. A later archived change that touched the same header the other way discharges it (same-date
or undated pairs discharge both ways, because the archive records no finer order). An unpaired
RENAMED line in an archived delta is reported too, since nobody can check it.
The main spec is read from the **index**, not the working tree and not `HEAD`, in ONE
`git cat-file --batch`, relative to the conductor root (so a conductor in a subdirectory of its
repository reads its own specs). The working tree would pass the exact loss this exists for —
0.48.0's archive rewrote two main specs, the commit staged only `openspec/changes`, and a later hard
reset discarded four ADDED requirements for two days. The index equals `HEAD` at rest and, between
`git add` and `git commit`, is what the next commit will record. **A change deliberately archived with
`--skip-specs` is waived, not fixed:** `update-epic <id> --spec-deltas-waived "<why>"` takes that epic
out of this report (the reason is the value and cannot be blank), and `update-epic <id> --clear
spec-deltas-waived` puts it back. The flag is refused for an epic outside the check's scope (a
delivered, openspec-lane epic whose change is archived), and a waiver is never silent: the briefing and
the `render` verb's output print `SPEC DELTAS WAIVED (N)` with the epic ids, so a waived epic whose
deltas really are missing is distinguishable from a clean one. A waived epic's archived change still
discharges other epics' obligations. **The stated cost: from
`openspec archive` until `git add`, the index still holds the old main specs, so a CORRECT archive is
reported in that window too** — stage `openspec/` whole and it clears. That window is why the
condition is never written into `PROJECT.md` (a tracked file that would then change with staging
state): `integrity`, the SessionStart briefing and the `render` verb's printed output carry it. It is a
standing condition, **never a refusal**: no archive path is refused on it, because pm's own closeout
records `delivered` before `openspec archive` moves the change. Where git cannot answer at all (no
repository), no presence or absence finding is made. The remedy it prints runs against a change that
is already archived (neither `openspec archive` nor the `openspec-sync-specs` skill acts on one): edit the main spec's
`## Requirements` so it holds what the archived delta requires — copy each block reported absent from
that delta, delete each block reported present, rename a RENAMED `FROM` header to its `TO` — then
`git -C <conductor root> add openspec/`.

`recorded-sha-the-repository-cannot-resolve` is the one with a deadline. A squash-merge orphans
every commit on the merged branch — they are reachable from no ref and the next `git gc` deletes
them (default `gc.pruneExpire`: two weeks) — which silently turns every `attributedCommits` entry
and every gate verdict's `baseSha`/`headSha` into a sentence about commits nobody can look at.
The check separates **orphaned** (still in the object store, recoverable now with `git tag`) from
**already gone**, and stays silent in a clone that resolves none of the record at all, because a
fresh, shallow or single-ref clone legitimately lacks that history and is not a disaster.

`epic-in-undefined-status` is the one that explains a backlog nobody can unstick. `KNOWN_STATUSES`
is enforced on write — `add-epic`, `update-epic` and `add-many` each refuse a status outside it —
so such a value never arrived through a verb, while the read side accepts whatever is stored and
must keep doing so or an existing state file stops loading. The consequence is the half a reader
cannot deduce: the epic is not `archived`, so it is non-terminal to every rule that tests for the
archived status. It is skipped by all the completion-shaped checks above, which makes the record
read cleaner than it is, and `dependencySatisfied()` answers true for `archived` and nothing else —
so every `depends-on` edge pointing at it reads unsatisfied forever, whatever waits on it stays
blocked, and it absorbs their effective priority for as long as the value persists. Measured across
27 distinct upstreams before this shipped: 26 epics in `status: "done"`. Reported, never repaired —
which legal status an undefined one should become is a judgment about what happened to the work.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" integrity
```

It writes no state, blocks no command, and repairs nothing. Each finding names the epic and the
remediation is a command you run — recording a real Gate 2 verdict, recording the disposition an
epic actually ended with, or removing a duplicate registration.

**On the first run after upgrading to 0.27.0, expect a burst of
`heal-archived-epic-passed-gate-2`.** Every repo that followed the documented `openspec-archive-change` skill →
heal flow lands on `outcome: unknown` rather than `delivered`: the migration only stamps epics
already `archived` in state, and the heal flips the rest afterwards, so they miss it by one step.
That is expected, not a bug. Each finding prints its step — at its simplest
`update-epic <id> --status archived --outcome delivered --no-deferrals`, but the step consults what
`delivered` requires of that epic, one part at a time: an open inline story names
`update-epic <id> --story <n> --done` first, and a checkbox source with open tasks gets the archive
carrying `--carried-to <epicId> --reason "<which tasks moved>"` — both, in that order, when both
parts hold open work. Run the step the finding prints, not
the bare form, which the gate refuses on open work. The archive gate lets an agent replace an
engine-written stamp, so nothing is frozen at `unknown`.

**`update-epic`'s archived-`delivered` regression refusal carries the same handoff.** An edit to an
archived `delivered` epic that would break what its archive met — re-pointing `--plan` at a plan
with an open task, say — is refused with the remedy lines first and an invocation that keeps
offering `delivered`. For a checkbox source's open tasks that invocation carries
`--carried-to <epicId> --reason "<which tasks moved>"`, since without it the filled invocation is
refused "task(s) outstanding". The handoff goes **only with `delivered`**: for any other outcome,
remove it and give that outcome's reason — work that was not delivered was not carried anywhere. Run it when the record looks
wrong, before a release, or when you want to know what the numbers in `PROJECT.md` are hiding.

## Spec coverage — `verify-specs`

`verify-specs` answers a different question from `integrity`: **which design documents have no
epics drawn from them?** It became answerable when epics gained `--spec` — see `/pm:epic`.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" verify-specs [--root <path>] [--headers]
```

It prints, for every `.md` file under the root (recursively, minus `README`/`INDEX`/
`CONTRIBUTING`), how many epics claim it and which ones; then the other half of the difference —
epics whose `specPath` names a document that is not on disk. It writes no state, repairs
nothing, and always exits 0.

**It is deliberately NOT an `integrity` check, and the distinction is the point.** `integrity`
reports shapes that *cannot* be true. A design document with no epic *can* be true and usually
is: a note, a reference, an abandoned sketch. A check that filed every one of them as a finding
would be the noise #138 removed from the plan-freshness warning — wrong 7 times out of 8 — and a
report people learn to skip is worse than no report. So this one prints an **inventory**, uses
none of `integrity`'s finding vocabulary, and is a verb you run when you want the question
answered rather than something that speaks at you on every `/pm:status`.

**The root is a default, not an assumption.** With no `--root` it looks in
`docs/superpowers/specs/`. If that directory does not exist it says **no spec root** and checks
nothing, which reads differently from "checked, everything covered" on purpose — a repository
that keeps its designs elsewhere must not get a confidently empty report. Point it at them:
`verify-specs --root docs/design`.

**Uncovered means look once, not fix.** Read the document; where it implies work nobody
registered, author an `add-many` batch whose entries each carry its `specPath` (`/pm:epic`
shows the shape). Where it implies none, it has already told you what it is. `syncIgnore`
tombstones are not consulted — `specPath` is many-to-one, so a tombstone left by removing one of
six epics must not make the document read as deliberately uncovered while five still cover it.

### `--headers` — the epics a document already names

Most design documents open with a header that already says which epics they are for:

```
**Epic:** `gh-82-claude-project-dir-overrides-cwd` (P2, untriaged) · **Issue:** cfdude/pm#82
**Relates:** `cross-session-epic-assignment` (#84, planned) · `epic-session-attribution` (planned)
```

`verify-specs --headers` reads those headers and prints, for every **uncovered** document, the
epic ids it names and the `update-epic <id> --spec <path>` line that would attach each one. It
**proposes and never applies** — the same split `/pm:triage` uses for asks: mechanical candidate
set, your verdict. The engine does not decide that a document and an epic belong together, and a
header is prose an author can typo, so nothing here writes state.

It reads a document's **body**, which the bare report deliberately does not — which is why it is
its own arm rather than always-on output.

**The parse is label-agnostic and region-bounded.** Any `**Anything:**` line in the leading
metadata block opens it; the first blank line ends it; backtick-quoted tokens matching the epic-id
format are the candidates, and the label each one appeared under is reported verbatim so you can
tell "this document is about it" from "it is related". Keying on a fixed list of labels was tried
and rejected: it dropped three real ids filed under `**Depends on (all three must land first):**`.

**A header id that names no epic is a finding, not inventory** — a stale header, a removed epic,
or a typo — and it is reported for **covered** documents too. A document whose first named epic
shipped can still name a second that never existed.

Why it exists: deriving the association from FILENAMES placed 8 of this repository's 10 documents
and structurally could not place the other two — `tracker-direction-and-freshness-design.md`
covers three epics whose ids share no stem with the filename. Those many-to-one cases are exactly
what `specPath` is for, and the header had the answer written down the whole time.

## Release planning — `release`

A release is a named grouping of epics the agent declares: an id, intent prose, an optional
target, and the epics deliberately cut from it. It exists because a release's scoping judgments
otherwise survive only in the session that made them — "what is in 0.27.0" has to be answerable
from `.conductor/state.json` alone, months later, without a conversation transcript.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.27.0 --intent "<what this release is for>" [--target <t>]
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.27.0 --member <epicId> [--member <epicId>]...
```

- **A new release id must match `^[a-z0-9][a-z0-9._-]*$`** — lowercase letters, digits, `.`, `_`,
  `-`. It is checked FIRST, before the missing-intent refusal and before any write, because that
  refusal prints `release <id> --intent …` with the id in it:
  `conductor: release '<escaped id>' cannot be created — a new release id must match … Nothing was written.`
  An existing release whose id predates the rule is still updated and shown by its stored id.
  Intent, target and every reason are free text, stored as written and escaped on display.
- **Intent prose is required to create one** and the same refusal covers naming a release that
  does not exist — an id with no statement of what it is for is unreadable later, which is the
  failure this records against.
- **Membership is one-way**: it lives on the epic as `epic.release`, at most one, and the release
  object carries no member list to fall out of step with it. Re-associating an epic MOVES it —
  and the move is RECORDED on the release it leaves: `release r2 --member e1`, with `e1` in `r1`,
  appends `{op: "unmember", epic: "e1", via: "member", to: "r2"}` to `r1`'s `amendments[]` and
  says so on stderr, so `release show r1` reads "moved to `r2`" rather than silently holding one
  epic fewer. No reason is demanded — the move is the decision and `to` records where it went.
  Re-adding an epic to the release it is already in writes nothing.
- **The engine proposes nothing.** No epic is auto-assigned, and adding, re-prioritizing or
  archiving epics changes membership for none of them. Grouping is a scope judgment, and the
  scope judgment is the thing being preserved.
- Re-running `release <id> --intent …` amends that release in place rather than registering a
  second one.

**Plan fields and "we are here" (0.55.0):**

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.55.0 [--theme "<line>"] [--rationale "<line>"] [--exit "<runnable check>"] [--order <n>] [--size major|minor|patch]
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.55.0 --clear theme [--clear target ...]
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release here 0.55.0 [--text "<line>"] [--next "<line>"]
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release here --clear-here
```

- **Each text field is one line of at most 400 characters; `--order` is a non-negative integer.** `--clear <field>` is
  repeatable and removes `theme`, `rationale`, `exit`, `order`, `size` or `target` (`--clear target` is the inverse of
  `--target`).
- **A release's status is never stored.** `planned`, `in-progress` or `shipped` is derived from `--deliver` and the members,
  so `--status` is not a flag.
- **`here` is a reserved release id.** `release here` records where the project is and `--clear-here` removes it; `release
  show` marks that release `(here)`. Once a mission milestone exists (`commands/mission.md`), `release show` and `render` mark
  releases `(critical path)`. `PROJECT.md` and the brief carry neither mark.
- `release --help` names every one of these verbs.

**Recording what you cut — `--defer`:**

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.27.0 --defer <epicId> --reason "<why it was cut>"
```

- **The reason is required.** It is the same reason-bearing disposition record every other
  ending uses, at a fourth scope, and it is what distinguishes an epic deliberately excluded
  from an epic nobody considered — leaving one queued is not an exclusion.
- **An exclusion is not an ending.** The epic keeps its status and gets no disposition of its
  own; it stays in the backlog because it is still work someone may do. What it does lose is
  membership of that release — an epic cannot be in a release it was cut from.
- Re-deferring the same epic with a NEW reason updates it and keeps the old one: `deferred[]`
  holds the current reason, and `{op: "redefer", reason, was, wasRecordedAt}` goes to the
  release's `amendments[]`, where `release show` renders both. The same reason again writes
  nothing. Re-adding a deferred epic with `--member`
  removes the exclusion and says on stderr what the removed record read, so a recorded judgment
  never disappears silently.
- **The reason can be inline**: `--defer "<epicId>:<why it was cut>"` splits on the FIRST colon —
  an epic id cannot contain one, so the reason keeps every colon it carries. The separate
  `--reason` form still works; supplying BOTH is refused rather than resolved by last-wins.

**Recording that a release shipped — `--deliver`, and its inverse `--undeliver`:**

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.27.0 --deliver
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.27.0 --undeliver
```

- `--deliver` sets `release.delivered = {recordedAt}`. It is a marker, not a judgment, so no reason is
  demanded. `integrity`'s `delivered-release-epic-left-open` reads it instead of guessing from the members.
  Marking an already-marked release changes nothing.
- `--undeliver` removes the marker (the release returns to the member-derived reading). It is refused
  when there is no marker to remove, and `--deliver` together with `--undeliver` is refused. Nothing is
  written in either refusal.
- A release recorded before this existed has no marker, and nothing needs migrating: absent means "derive
  it from the members", exactly as before.

**Reading a release back — `release show`:**

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release show 0.27.0   # one release, in full
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release show          # every release, one line each
```

It renders intent, target, whether the release carries the **delivered marker**, the **derived** members, the deferrals with their reasons, the
cross-spec verdict in the same wording every other surface uses, and any amendments. That derived
half is the point: membership lives on the epic, so a reader who opened the release object saw
`deferred[]` populated and members absent — which reads as "exclusions and no members", the
opposite of the truth. It is a pure read: it saves nothing and re-renders nothing.

It also prints a derived **`candidate review:`** line, computed from the CANDIDATE members' existing
Gate 2 records with nothing stored (the `release-candidate` skill has the procedure). A candidate
member is a release member that is not archived and has at least one attributed commit. The line reads
`converged at <sha>` when every candidate member carries a passing Gate 2 verdict over one shared range
(the same base AND the same head); otherwise `NOT converged`, listing each distinct range with its
members, each member with no Gate 2 verdict (a withdrawn Gate 2, or one with no recorded head, counts
as no verdict) and each member whose verdict is `fail`. A release with no candidate
members prints no such line.

`release show` takes at most one further positional; a second is refused before anything runs.
`release show --force` is refused by the read form itself: `--force` passes the engine's
command-line check because `release` mutates, and the read form declines every flag.

`show` is RESERVED as the first positional, so a release cannot be named `show` — a keyword whose
meaning depends on what else you typed is resolved by guesswork, and this engine resolves nothing
by guesswork.

**Undoing either write — `--unmember` and `--undefer`:**

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.27.0 --unmember "<epicId>:<why it is not in this release>"
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" release 0.27.0 --undefer  "<epicId>:<why it is back in scope>"
```

- **Each requires its reason** — inline or via `--reason`, exactly as `--defer` does — and the
  reason LANDS, in the release's `amendments[]`, where `release show` renders it. A reason demanded
  and then discarded would be worse than one never demanded.
- **`--unmember` is not `--defer` under another name.** `--defer` records an EXCLUSION: this epic
  was considered and cut. `--unmember` says the pointer should never have been there — the
  `remove-epic` analogue at release scope. Both clear the pointer; only one leaves a deferral.
- **`--undefer` does not make the epic a member.** It removes the exclusion and keeps what that
  exclusion said (`was`); membership is a separate decision, made with `--member`.
- **The implicit undefer `--member` already performed is recorded the same way**, carrying
  `via: "member"` and no invented reason — `--member` demands none, and a fabricated reason is
  worse than an absent one.
- Both refuse an unknown epic, and `--unmember` refuses an epic that belongs to a DIFFERENT
  release rather than silently deleting that release's pointer.

## The gate procedure — required task items

Carried into every change's own task list as NUMBERED REQUIRED TASK ITEMS, never as review
guidance. The form was measured, not guessed: across one audited repository a rule carried by a
mandatory task section reached 14/14 subsequent changes, while the same rule written as a prose
bullet reached 3/15.

1. **Call-site completeness sweep.** For every rule, guard or invariant the change introduces or
   modifies, enumerate ALL call sites of the thing being guarded — derived mechanically (`rg` for
   the callers), never a list typed from memory — then state where the rule holds and where it
   does not, and justify each omission. A guard added at one call site while an identical sibling
   site is left untouched is a FINDING, not a detail: both gates are diff-scoped and structurally
   cannot see an edit absent from a file the diff never touched.
   A DATA reference is a call site too: for every field the change adds that holds another
   record's id, enumerate the places that write it, read it and REMOVE it. A deletion path that
   strips one holder and not its siblings leaves a dangling reference — the record rendering a
   pointer to something that no longer exists — and it is invisible to both gates for the same
   diff-scoped reason.
   AN OPERATION HAS AN INVERSE, and the sweep above cannot reach it. Enumerate the inverse of
   every operation the change adds or modifies — set against unset, add against remove, append
   against replace, enable against disable, grant against revoke — then name and justify each
   inverse that is not shipped, exactly as an unguarded call site must be. An operation shipped
   without its inverse, and not justified, is a FINDING. Why the sweep misses this class is
   mechanical, not a matter of diligence: enumerating the callers of a thing that is written
   never leads to the question of whether it can be unwritten. Six instances shipped past both
   gates here while the call-site obligation was already in force, and the most consequential
   was a safety surface: pre-authorization grants accumulated with no revoke, so turning autonomy
   off left every prior grant intact and turning it back on silently restored all of them. It was
   closed by shipping the inverse — `set-autonomy <id> --revoke` — and the evidence is kept rather
   than deleted, because a practice recorded without what went wrong to earn it reads as a
   preference.
2. **Verify against the commit, not the working tree.** The commit is the unit of verification.
   Reading a file in the working tree is NOT verification. For every task, run
   `git show --stat <that task's sha>` and assert that every file the task claims to change
   appears in THAT commit. A task whose claimed file is absent
   from its commit FAILS, even though the working tree holds the intended edit, the suite passes
   and both gates are green.
3. **Declare lifecycle bookkeeping.** A task that is bookkeeping about the change's own lifecycle
   rather than its work — above all the task that archives the change itself, which always
   qualifies — carries the literal marker `<!-- pm:lifecycle -->` on the task line. The engine
   infers this from nothing else: not the wording, not the commands the text names, not the
   position in the file. Mark it when the task source is authored OR AMENDED — a source written
   before this capability existed gets the marker the first time you touch it, or its archive task
   counts as outstanding work forever. The marker is pm's alone and it collides with an upstream
   lint: `openspec validate --archived` knows nothing about it, counts raw checkboxes, and
   therefore FAILS every correctly archived pm change — reporting `1 incomplete task` against the
   same file pm reports complete with `· N lifecycle`. Its own help text offers it for pre-commit
   linting; do NOT wire it into a pm-managed repo. Nothing clears that failure: ticking the archive
   task would be a false record and dropping the marker would break pm's own archive gate. Ignoring
   a marked line upstream is the clean fix and it is not pm's to make.
4. **Attribute every commit to its epic.** At the moment each commit is made, record it:
   `update-epic <id> --attribute-commit <sha>`. The engine infers attribution from nothing — not
   the files a commit touches, not an epic id in a message — so an unrecorded commit is a commit
   the epic's Gate 2 cannot be checked against. The per-task conventional commit of an OpenSpec
   apply loop always qualifies. Work already in flight is covered too: catch up in the order the
   commits landed, then keep attributing forward. Each value is resolved when it is written and
   stored as its full object name — `HEAD` or a tag records the commit it names at that moment, and
   a value that is not a commit in this clone is refused with nothing written. The array is
   append-only — the engine never reorders it and records each commit once (a repeat is a no-op) — and **every attributed commit
   must be reached by** a recorded Gate 2 `headSha` (equal to that head or an ancestor of it),
   whatever position it holds: one the reviewed head does not reach reads as a stale verdict and
   refuses the archive. **One exclusion:** the commit that moves
   the change's directory (`changeRoot` from `openspec status --change <id> --json`) into its archive, and any commit that only relocates or deletes a
   change's artifacts rather than implementing its work, is lifecycle bookkeeping and
   MUST NOT be attributed — that move lands after the reviewed range by construction, so attributing it makes
   the epic's own Gate 2 stale at the instant the archive gate reads it. The same holds for the
   lifecycle commits a required task makes AFTER Gate 2 is recorded (the lessons item 7 routes, the
   task-list tick): commit them before recording Gate 2 where you can, and do not attribute them
   where you cannot — the engine says so when an attribution turns the verdict stale, and
   `--withdraw-commit` undoes it.
5. **Review a release's specs against each other.** Gate 1 and Gate 2 each take ONE CHANGE as
   their unit, so nothing above them asks whether a release's specs AGREE. Before the `openspec-apply-change` skill runs
   on any release holding **two or more spec files** — counted FLAT across its member changes, so
   one change carrying six specs qualifies — and again after any round of concurrent amendment,
   dispatch FRESH-CONTEXT reviewers at the release's whole spec set (one under `standard`, two
   with different lenses under `thorough`) and ask the six questions: contradiction, double
   ownership, unmeetable requirements, gaps against the proposal's Resolves list, vocabulary
   forks, and shared chokepoints. Split every finding into BLOCKS and POLISH, fix the BLOCKS,
   decline most POLISH and say why — a review of a large document always returns something, so
   "no findings" is not a stopping condition. A contradiction is never POLISH. Then record the
   verdict: `record-cross-spec-review <releaseId> --verdict pass|fail --reviewer "<identity>"`.
   The engine enumerates the spec set from disk and hashes it, so a spec ADDED to the release
   afterwards — or a reviewed spec amended — marks the verdict stale on every surface; a set you
   assert instead would go stale in exactly the way this gate exists to catch. Measured here:
   this pass returned 5 Critical and 10 Important against six specs that had each passed
   `openspec validate --strict` and would each have passed Gate 1 alone, including a flagship
   scenario that was unreachable.
6. **End work by recording a disposition.** An epic, a story, a deferral or a release exclusion
   ENDS by recording a terminal disposition carrying its required reason, and
   never by removing the record. The archive verb takes TWO halves in ONE invocation — the
   disposition AND a deferral assertion — because the gate refuses either half alone:
   `update-epic <id> --status archived --outcome delivered|killed|superseded|abandoned|declined|unreconstructable --reason "<why>" --no-deferrals`
   (every outcome except `delivered` requires the reason). `--no-deferrals` is the explicit
   "there are none" and is a claim, not a default — swap it for `--deferral
   "<epicId>:<artifact section>"` where work is now held by a registered epic, or
   `--declined-deferral "<what>:<why not>"` where you are deliberately not doing it; both
   repeat, and the engine will not read your artifacts to guess.
   Deletion removes the record of projected work, which is
   precisely what a disposition exists to preserve. `remove-epic` stays available and ungated for
   what it is for: an epic registered in error, a duplicate, a mistake made a minute ago — where
   there is no disposition to record because there was no work.
7. **Route what the work taught you.** A change teaches three kinds of thing and each has a
   different destination. Route them BEFORE the change closes, while the evidence is still
   recoverable. Nothing above this asks, so silence here reads as "nothing was learned" rather
   than "nobody looked", and the two are indistinguishable afterwards.
   A **practice, gate or discipline** you adopted to get this change done: register it as an
   epic, and file it with the tracker as well when it belongs to a product other people use.
   **The evidence goes with it** — what went wrong that made the practice necessary, with
   numbers. That evidence is the strongest part of the eventual spec and it is unrecoverable
   later; a practice registered without it reads as a preference.
   **Friction in the tooling** that you routed around: file it — `/pm:feedback [bug|feature]
   "<summary>"` for `pm` itself, and wherever it is tracked for anything else. **This is the
   direction that gets missed**, and the reason is mechanical: a workaround produces working
   output, so nothing looks broken and nothing prompts. Hand-editing a file a tool owns because
   no verb exists for it, a command the tool EMITTED that did not run as written, a convention
   you invented that the tool should have supplied, anything you did twice by hand that it could
   have done once — each of those is a filing, not a footnote. Measured: two sessions hit one
   broken recipe in an afternoon, each invented a workaround, neither reported it until asked.
   A **process failure** — how we work, rather than what the tool should do: a lesson file in
   `docs/lessons/`, carrying its `trigger` written as the situation BEFORE the mistake, a
   concrete `cost`, and `enforced_in` naming where its rule actually binds. Give it a `detect:`
   matcher only where the situation is recognisable with near-certainty — the `lesson-advice`
   hook fires on that matcher before the next mistake, and a hook that is wrong 7 times in 8
   trains everyone to ignore the one time it is right, so a lesson that cannot be matched
   precisely stays retrieval-only.
   Name which of the three it is out loud. A process lesson filed as a feature request never
   gets built, and a product gap written down as a lesson never gets fixed.
8. **Prove every guard can fail.** A green test distinguishes nothing unless it can go red, and both
   gates read a diff, so neither can see a test that cannot fail. For each guard this change adds,
   MUTATE it — remove or invert its condition — and run the tests: one must fail. Save and commit the
   run as `mutation-evidence.txt` beside the change or plan, so the gate can read it rather than
   trust a sentence. A SURVIVING mutant is a finding to fix, not a test to delete. No guard added:
   say so, and why, instead of an evidence file, exactly as an unguarded call site must be
   justified; a docs-only change and a skipped pass must not look alike. Write every RED note
   task-relative ("fails after 2.4"), never a bare "fails today"; re-run it when its own task
   starts, because a RED note written against the release baseline goes stale as its own change
   lands. The `mutation-pass` skill carries the method and a worked example.
9. **Stop and escalate at the second failure.** One retry is iteration; the second failure of the same
   kind (the same test, reviewer finding or error after a fix aimed at it, in any role, `certify` included)
   is a STOP. Stop same-tier retries, hand the evidence (output, what was tried, the diff) to the model the
   `review` role resolves to (`profile` prints it; default `opus`; the advisor tool if the platform has one)
   and ask what is wrong and how to resolve it. At or above that tier: ask the user. No switch or autonomy
   grant covers continuing; note a person's go-ahead with `record-decision`, or with
   `update-epic <id> --notes "floor override: <what/why/who>"` while tracking is off. A `spend-guard` STOP
   too: escalate once, to the stricter target (the user outranks a model tier). At closeout state each
   stop that fired, or "none".
