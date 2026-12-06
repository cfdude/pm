---
description: Register a non-OpenSpec epic in the conductor (lane-tagged)
allowed-tools: Bash, Read
---

Register an epic in a non-OpenSpec lane (superpowers, claude-code, decision, external) —
for work that is correctly routed away from OpenSpec but still belongs in the system of record.

Usage: `/pm:epic add <id> "<title>" <lane> [priority] [--status <untriaged|queued|active|paused|later|blocked|planned|archived>] [--parent <id>] [--external-id <KEY>] [--external-url <url>] [--plan <path>] [--spec <path>] [--link type:epic:reason] [--description "<why>"] [--summary "<one line>"] [--why-now "<one line>"]`

Use `--status planned` for roadmap work you intend to do but haven't proposed/scaffolded yet
(default status is `queued`). Use `--parent <id>` to nest this epic under an existing parent
epic (e.g. a sprint over its child tickets); the parent must already exist and the link may not
form a cycle. Use `--external-id`/`--external-url` to link the epic to an issue in a configured
external tracker (see `/pm:tracker`). The matching engine flags are added to the `add-epic`
invocation.

`--link "<type>:<epic>[:<reason>]"` (repeatable) is validated, not just parsed: **both halves**.
`<epic>` must be an already-known epic id, the string must split into at least `type` and
`epic`, and `<type>` must be one of the known link types below. A malformed value (wrong segment
order, a typo'd epic id, a typo'd type) is rejected with a clear error instead of being silently
stored as a garbage or inert link object — this used to succeed silently, which is how a bad
link could end up in `state.json` with no CLI path to fix it.

**The link-type vocabulary.** There are six, and they are not equal — only two change what the
engine does, so pick by what you want to happen, not by what reads best:

| Type | What it does |
|---|---|
| `depends-on` | **Read.** Orders the queue: a blocker is listed (and picked by `/pm:next`) before the epic waiting on it. This is the one to reach for when work is genuinely blocked. |
| `supersedes` | **Read.** Marks the named epic as replaced — `/pm:triage` will not consolidate a new ask into it, and `integrity` reports it if it never ended. Lives on the epic that REPLACES, naming the one replaced. |
| `may-invalidate` | Protocol state the engine writes at a detour PUSH, carrying the arming record `reconcileOnResume` (true only from `push-detour --reconcile`; a link you supply with `--link` is written `false`). `record-reconcile` hangs the reconcile verdict on an ARMED link and never creates one. Nothing switches on the type. |
| `relates-to` · `blocks` · `resolves-blocker-for` | **Annotation only.** They record a relationship for a reader; no engine behaviour reads them. |

`resolves-blocker-for` is deliberately **not** a synonym for `depends-on`: the detour protocol
puts it on the *detour*, naming the parent it unblocks, so recording it as `depends-on` would
say the detour depends on the epic it is unblocking — an inverted edge the queue sorter would
act on. If you want ordering, put `depends-on` on the epic that is waiting.

Links already in a record with some other type (written before this validation existed) still
load and still render — validation is on write only. `integrity`'s `link-of-unknown-type` check
reports each one so it can be corrected deliberately rather than rewritten by a guess.

`--spec <path>` records the **design document** this epic's work was drawn from. It is
provenance, plus the change association below — no progress is read from it, no scan registers epics from it —
and it is deliberately **many-to-one**: a design too large for a single implementation plan
enumerates N chunks, and every one of those epics carries the same `--spec`. That association is
what makes "which design documents have no epic?" answerable at all; ask it with
`verify-specs` (see `/pm:status`). A path inside an OpenSpec change (the change's directory, `changeRoot` from `openspec status --change <name> --json`, by default `openspec/changes/<name>/…`, or its archived directory) also
records which change the epic owns, whatever the epic is called: `integrity`'s
`archive-directory-has-no-epic` and `sync`'s archive backfill both read it, so a change proposed under a
different name than its premise epic is held by that epic instead of reported as unheld (or registered a
second time). `--clear spec` / `--clear plan` is the inverse. `--plan`/`--spec` are independent: an epic may carry
either, both, or neither.

`--description "<why>"` records the epic's **durable rationale** — why this epic exists and what
would make it worth revisiting — and it is available on `add-epic`, `add-many` and `update-epic`
alike. Set it in the call that CREATES the epic. Two surfaces read it, and both read it when you
are not in the room to explain: `PROJECT.md`'s Backlog section renders it beside every `planned`
and `later` epic (that section's whole premise is "registered for later, with the rationale that
justified registering it"), and `/pm:triage` tokenizes id + title + description together when it
scores an incoming ask against this backlog. An epic registered with a thin title and no
description is illegible on both — it sits in the backlog saying nothing about itself, and the
ask that arrives a month later under a different name shares no vocabulary for triage to match
on — the duplicate-under-another-name failure `/pm:triage` exists to catch, with the field that
would have carried the shared words left empty. Same
argument as `--add-story` below: register the rationale the triage you just did already produced,
because nothing ever comes back to add it. It REPLACES wholesale on each set, and it is not
`--notes` — the two are distinct and neither substitutes for the other; see the paragraph under
`update-epic`.

`--summary` and `--why-now` are the **one-line** companions to `--description`, for a board that has room for one line
per epic: `--summary` says what the epic is in plain words (at most 200 characters), `--why-now` why it matters now (at
most 300). Both are on `add-epic`, `add-many` and `update-epic`, and neither touches `description` or `notes`. When a
command moves an epic out of `untriaged` (or registers one) into any status other than `untriaged` or `archived`, and the
epic still lacks either, it prints one stderr line naming the epic, each missing field and the flag that sets it. That is
a **warning only**: the write still happens and the exit code is 0. Archiving, and a write that leaves the status
unchanged, never warn.

**Registration and last-touched dates are stamped for you; no flag sets either.** From 0.40.0 on,
every epic carries `createdAt`, written by `pushEpic()` — the single sink every creation surface
routes through, so a new surface inherits the stamp instead of having to remember it. `touchedAt`
advances inside `saveState()` on any write that genuinely changes the epic's stored content, and
on no write that changes nothing. Both are ABSENT-TOLERANT: an epic registered before 0.40.0 has
no registration date and absence there means UNKNOWN — never today's date, never another field's.
`recover-created-at` (see `/pm:upgrade`) backfills the first from git history where the history
holds the evidence, and leaves it absent where it does not.

**Every value-bearing flag is REFUSED when its value is missing or blank, on every command that
accepts it** — `add-epic`, `update-epic`, `record-gate-review`, `record-cross-spec-review` and
`release` alike, plus the equivalent key in an `add-many` batch document. `--clear-links`,
`--no-deferrals` and `--done` are the three flags that legitimately carry no value; everything
else exits non-zero rather than writing the epic with the field quietly absent. The rule lives on
the shared flag registry, not in each command, so a flag added tomorrow inherits it. Before this,
`add-epic --plan` with no value exited 0 and created the epic with no plan attached while
`update-epic --plan` refused the identical mistake a minute later.

1. Parse the user's request into: id (kebab-case), title, lane (one of
   openspec|superpowers|claude-code|decision|external), priority (P0–P3, default P?),
   optional parent, optional external id/url, optional plan path, optional links, and the
   rationale for `--description` (the triage that got you here already stated it).

2. Run the engine:

   ```bash
   node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" add-epic \
     --id "<id>" --title "<title>" --lane "<lane>" --priority "<P?>" \
     [--status "<status>"] [--parent "<parent-id>"] \
     [--external-id "<KEY>"] [--external-url "<url>"] \
     [--plan "<docs/superpowers/plans/...md>"] [--spec "<docs/superpowers/specs/...md>"] \
     [--link "blocks:<id>:<reason>"] [--description "<why this epic exists>"] \
     [--add-story "<milestone>" --add-story "<milestone>" …]
   ```

   `--add-story` is repeatable and lands the epic's milestones in the SAME write as the epic —
   see "Stories" below. Register the decomposition the planning phase already produced; adding
   it one call at a time afterwards is why most epics never get any.

   If `${CLAUDE_PLUGIN_ROOT}` is empty:
   `ENGINE="${CLAUDE_PLUGIN_ROOT:+$CLAUDE_PLUGIN_ROOT/scripts/conductor.mjs}"; [ -f "$ENGINE" ] || ENGINE=$(ls -t ~/.claude/plugins/cache/*/pm/*/scripts/conductor.mjs 2>/dev/null | head -1); node "$ENGINE" add-epic …`

3. Show the result with `/pm:status`.

---

## The command line — help, quoting, `--force`

Every engine verb on this page is held to one pre-dispatch check, which runs before anything is
written:

- **`--help` or `-h` anywhere after the verb prints that verb's help, exits 0 and writes
  nothing** — `remove-epic e2 --help` removes nothing. In a flag's value position it is refused
  instead, because there it is data:
  `conductor: --title requires a value — '--help' arrived where that value belonged and was read as a flag, not as the value. If it IS the value, write --title=--help`
- **An undeclared flag is refused by name**, with the flags the verb does accept.
- **Quote every multi-word value.** A token no flag consumed is a positional, and one beyond what
  the verb reads is refused before anything is written:
  `conductor: add-epic takes no positional arguments — 'Title' is an extra argument it does not read. Nothing was written.`
  followed by `If 'Title' belongs to --title's value, quote the whole value.`
- **An epic id is positional wherever a verb takes one.** `remove-epic --id e2`<!-- pm:refused id-as-flag -->, `set-active --id
  e2`<!-- pm:refused id-as-flag --> and the rest are diagnosed with the line you meant, not only on `update-epic`.
- **`--force` is accepted on every mutating verb here** — `add-epic`, `add-many`, `update-epic`,
  `reorder`, `remove-epic`, `set-active`, `clear-active`, `set-autonomy` and
  `record-gate-review` — and refused on read-only verbs. It belongs to the guarded write of
  `.conductor/state.json`, not to any verb's parser, so it may stand anywhere on the line and is
  never read as an id. `add-epic`, `update-epic` and `claim` used to refuse it outright.
  `node "$ENGINE" <verb> --help` lists it under "Accepted on every mutating verb".
- **`--session <name>` is accepted on every verb that can change an epic** (the verbs whose `--help` lists it:
  `add-epic`, `update-epic`, `set-active`, `claim` and the rest), with `PM_SESSION` as the fallback. When such a
  verb's save changes an epic and an identity resolves, the SAME write records it on that epic as `sessions`: one
  `{session, firstAt, lastAt}` entry per distinct name, in first-seen order, only `lastAt` moving on a later
  write. It says which sessions wrote the record, not who did the work. No identity, no field; a write that
  changes nothing records nothing. The name is opaque (pm never derives or checks one) and must be non-blank, at
  most 128 characters, with no control character; anything else is refused before any write, on `claim` and
  `unclaim` as well. A hook never validates, refuses on or records an identity. `sessions` is engine-written
  history with no clear: a mistyped name is a true record of what was typed.

## Ids are refused at input; free text is escaped on display

An **epic id** must match `^[a-z0-9][a-z0-9._-]*$` at `add-epic` and `add-many` (a batch with one
bad id writes nothing), and every other registration path applies the same rule — `sync` and the
archive backfill skip a name that fails it and say so (see `/pm:sync`). A **release id** must match the
same format when the release is created (see `release` in `/pm:status`).

**Free text is stored exactly as written** — titles, descriptions, notes, story titles, every
reason, session names, reviewer identities — and is **escaped wherever it is displayed**: a
newline or other control character (C0, DEL, C1, U+2028, U+2029) prints as a visible escape
(backslash, `u`, four hex digits), so no value can start a line of PROJECT.md, the session brief,
the rules block, `integrity`, a hook's output or a refusal. A PROJECT.md table cell additionally
escapes `\` and `|`, so a value can neither add nor split a cell. A refusal quoting an unknown id
quotes it the same way, on one line.

**A stored id holding a control character gets no command.** Only a record written by an older
engine can hold one. Every printed command that names an epic or release id goes through one
printer, which shell-quotes an id outside the format (a legacy `My Plan`) — but an escaped id would
name a different record and a raw one would break the line, so in place of the command it prints
`epic '<escaped id>' holds a control character; no verb can rename it` (or `release '…'`). It
never tells you to hand-edit `state.json`.

## Bulk create — `add-many`

To register a parent epic and its children in one atomic operation (e.g. a sprint of audit
tickets), author a JSON batch and pass it with `--from <path>` (or `--from -` for stdin):

```json
{
  "parent":  { "id": "sprint-2026-06-25", "title": "Pre-staging sprint", "lane": "external", "priority": "P0", "status": "queued" },
  "epics": [
    { "id": "job-506", "title": "[JOB-506] HMAC-verify webhooks", "lane": "external", "priority": "P0", "externalId": "JOB-506", "externalUrl": "https://onvex.example/JOB-506" },
    { "id": "job-507", "title": "[JOB-507] …", "lane": "external", "priority": "P1", "externalId": "JOB-507",
      "stories": ["Verify the signature", {"title": "Backfill old events", "done": true}] }
  ]
}
```

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" add-many --from /path/to/batch.json
```

- If `parent` is present it is created first and each `epics[]` entry defaults its `parent` to it.
- **Atomic:** every entry is validated up front (id format, uniqueness vs existing AND within the
  batch, lane, status, parent refs/cycles). On any failure nothing is written and the command
  exits non-zero naming the offender. A valid batch is persisted in a single write — no `&&`
  chaining, no write race.
- JSON only (the engine is zero-dependency). `parent` is optional; a bare `{ "epics": [...] }`
  batch works too.
- **The document itself is checked too.** It must be a JSON object whose only keys are `parent`
  (one entry object) and `epics` (an array). A misspelled `"epic": [...]` used to create the parent
  alone and exit 0; it is now refused by name and nothing is created.
- **`links`** is an array, and each element is either a `"<type>:<epic>[:<reason>]"` string (the
  `--link` grammar) or a `{"type": …, "epic": …, "reason": …}` object — nothing else. The target
  must be an epic already in the record or an entry of the same batch (earlier or later), and the
  type must be a known link type. A string link used to be dropped, a link to a missing epic stored
  dangling and a target-less link stored unrenderable, all with exit 0; each is now refused by name.
- **A tracker item maps to one epic.** An entry whose `externalUrl` (or, with no URL on either side,
  `externalId`) is already held by an epic in the record — archived ones included — or by an earlier
  entry of the same batch is refused, naming the holder.
- **A batch key is not a command-line flag.** `add-many --from b.json --external-id X`<!-- pm:refused unknown-flag --> is refused
  before the batch is read (`unknown flag --external-id for add-many — it accepts: --from,
  --force`); it used to create the batch and drop the flag.
- **`description`** is the durable rationale, in state-key spelling — a batch entry carries
  `description`, not `--description`, exactly as it carries `externalId` rather than
  `external-id`. A bulk-registered epic is the one that needs it most: a batch entry's title is
  usually a ticket line or a chunk number, and the reason that chunk exists lives in a design
  document nobody re-reads before triaging the next ask against it.
- **`summary`** and **`whyNow`** are the one-line fields, in state-key spelling, with the same limits (200 and 300
  characters) and the same refusal, in the same up-front pass.
- **`stories`** is an array of plain titles, or `{"title": "...", "done": true}` objects where a
  milestone is already behind you. Validated in the same up-front pass as everything else — a
  blank title or a non-boolean `done` refuses the whole batch and creates nothing.
- **`specPath` is the design-document fan-out.** A batch is written in **state keys**, not flag
  names, so the key is `specPath` (as `planPath` is, and `externalId` rather than
  `external-id`). This is the shape a design too large for one implementation plan needs: one
  atomic write registering every chunk it enumerated, each entry naming the same document.

```json
{
  "parent": { "id": "mi-dev-to-prod", "title": "Dev→prod workflow", "lane": "superpowers",
              "specPath": "docs/superpowers/specs/2026-08-05-mi-dev-to-prod-workflow-design.md" },
  "epics": [
    { "id": "chunk-1-promotion", "lane": "superpowers", "priority": "P1",
      "specPath": "docs/superpowers/specs/2026-08-05-mi-dev-to-prod-workflow-design.md" },
    { "id": "chunk-2-rollback", "lane": "superpowers", "priority": "P2",
      "specPath": "docs/superpowers/specs/2026-08-05-mi-dev-to-prod-workflow-design.md" }
  ]
}
```

  **Enumerating the chunks is YOURS, not the engine's.** Nothing reads inside a design document
  to find the work it implies — heading conventions vary too much for that to be reliable, and
  23 of 125 deferred items in the survey behind this capability sat under no heading at all. You
  are reading the design anyway; author the batch. The engine's only job is the set difference
  afterwards, which `verify-specs` reports.

## Write-back — `update-epic`

To change an epic that already exists (notably, to record a tracker key after creating the issue):

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" update-epic <id> \
  [--title <title>] [--external-id <KEY>] [--external-url <url>] [--parent <id>] \
  [--status <status>] [--priority <P?>] [--link "<type>:<epic>[:<reason>]"] \
  [--clear-links] [--clear <field>] [--spec-deltas-waived "<why>"] [--gate1-waived "<why>"] [--lane <lane>] [--plan <path>] [--spec <path>]
```

**Every flag `update-epic` accepts.** The list below is the whole surface — an unlisted flag
exits non-zero naming itself, so a flag you cannot find here is a flag that does not exist. All
of them are declared once in `EPIC_FLAGS` (`scripts/lib/constants.mjs`), which is also what
`add-epic`'s and `add-many`'s surfaces are projected from, so the three can never drift apart.

| Flag | Writes | Notes |
|------|--------|-------|
| `--title "<t>"` | `title` | |
| `--status <s>` | `status` | validated; `archived` runs the archive gate — see below |
| `--priority <p>` | `priority` | one of `P0\|P1\|P2\|P3\|P?` (`P?` = not yet triaged); anything else is refused and nothing is written |
| `--lane <l>` | `lane` | re-routes in place |
| `--plan <path>` | `planPath` | attaches a plan to an epic created without one. A trailing-slash value, or a path that exists and is not a regular file (a directory), is refused naming it — a plan is a file; a path that does not exist yet is still accepted (a plan may be attached before it is written). Same rule on `add-epic` |
| `--spec <path>` | `specPath` | the DESIGN DOCUMENT this epic's work was drawn from — provenance only, **many-to-one**. Same file-not-directory refusal as `--plan` |
| `--parent <id>` | `parent` | no self-parent, no cycle |
| `--link "<type>:<epic>[:<reason>]"` | `links` | **repeatable**; APPENDS. A repeat of an already-recorded `(type, target)` updates that entry's reason in place — never a second row |
| `--clear-links` | `links` | empties it; **combinable with `--link`** in one invocation, which is how a malformed link is replaced atomically. **Refused** on an epic that owes a reconcile and holds an armed (or pre-0.44.0) `may-invalidate` link — the clear-and-re-supply repair included — until `record-reconcile` answers it |
| `--clear <field>` | the named field | **repeatable**; unsets a field whose absence is legal. Names the FLAG (`--clear plan`, not `planPath`). Clearable: `parent`, `external-id`, `external-url`, `plan`, `spec`, `description`, `summary`, `why-now`, `external-updated-at`, `spec-deltas-waived`, `gate1-waived`, `review-mode`, `verbosity`, `model`, `created-at`, `initiative`, `kind`, `off-mission-reason`, `off-initiative-reason` — the set is `nullable: true` in `EPIC_FLAGS`, and the refusal enumerates it live. A set-only field is refused with the registry's own reason |
| `--description "<why>"` | `description` | durable rationale, REPLACED wholesale on each set |
| `--summary "<one line>"` | `summary` | what the epic is, in plain words. One line, at most 200 characters; an empty, multi-line or longer value is refused and nothing is written. Replaces on each set; `--clear summary` is the inverse. Never touches `description` or `notes`. The boards show it |
| `--why-now "<one line>"` | `whyNow` | why the epic matters now. One line, at most 300 characters, validated and cleared like `--summary` (`--clear why-now`) |
| `--notes "<what>"` | `notes` | APPEND-only trail of `{at, actor, text}`; reads as activity |
| `--initiative <id>` | `initiative` | the epic's ONE primary initiative, which must be recorded with the `initiative` verb. Setting a new primary stamps `initiativeJoinedAt`; re-setting the same value keeps it. Refused when the id is not a recorded initiative, or when it is one of the epic's secondaries. Inverse: `--clear initiative` (removes `initiativeJoinedAt` too; announced) |
| `--secondary-initiative <id>` | `secondaryInitiatives` | an initiative the epic ALSO serves. **Repeatable**; a repeat is ignored; one equal to the primary is refused naming it. Inverse: `update-epic <id> --remove-secondary-initiative <id>` (repeatable; refused when the id is not a secondary of this epic) |
| `--kind initiative-work\|health` | `kind` | what the epic is FOR. **Health is bugs, security fixes, dependency and stack upgrades, deprecation work, and test and tooling debt, never new internal capability**; everything else is `initiative-work`. A release's 80/20 split counts members by it; a `claude-code` epic with no kind reads as `initiative-work` when it names an initiative and `health` otherwise (the board export's `effectiveKind`). Any other value is refused. Inverse: `--clear kind` |
| `--off-mission-reason "<line>"` | `offMissionReason` | the recorded answer to "does this serve the mission?", one line of at most 300 characters. Once recorded, the agent does not re-flag it. Inverse: `--clear off-mission-reason` |
| `--off-initiative-reason "<line>"` | `offInitiativeReason` | the recorded answer to "does this serve its release's initiative?", one line of at most 300 characters. It silences the planning warning for good and leaves the epic counted `unaligned` in the split. Inverse: `--clear off-initiative-reason` |
| `--add-non-goal "<line>"` | `nonGoals` | a thing this epic will not do (`add-epic`, `update-epic`; `add-many` takes a `nonGoals` array of strings). **Repeatable**, appended in order as `{id, text, addedAt}` with per-record ids `n1`, `n2`, ...; one line of at most 300 characters, and one bad value refuses the whole invocation. Inverse: `update-epic <id> --remove-non-goal "nN:<why>"` (marks it removed, with the time and reason, split at the first colon; not repeatable; the record is kept). the board export lists the active ones as `nonGoals` |
| `--external-id <KEY>` | `externalId` | |
| `--external-url <url>` | `externalUrl` | the globally unique dedup key — one tracker item, one epic: setting a URL another epic holds (archived included) is refused naming it; `--clear external-url` on the holder frees it. Compared exactly after trimming surrounding whitespace — a trailing `/`, the host's case or a query string make a different URL, so record the tracker's canonical URL |
| `--spec-deltas-waived "<why>"` | `specDeltasWaived` | records that a delivered change's archived spec deltas were **deliberately not applied** to the main specs (a change archived without applying its specs); the value IS the reason, so a blank one is refused. **Refused unless the epic is in the check's scope**: a delivered, openspec-lane epic whose change directory is archived (moved by the `openspec-archive-change` skill into its archived directory) (the refusal names that scope and writes nothing). A waiver is listed, never silent: the briefing and the `render` verb's output print `SPEC DELTAS WAIVED (N)` with the epic ids. `integrity`'s `delivered-epic-spec-deltas-absent` and the briefing's spec-sync block then stop reporting the epic. It removes the epic from that report only: its archived change still discharges other epics' obligations. Inverse: `--clear spec-deltas-waived` (the epic is reported again; the clear is announced) |
| `--gate1-waived "<why>"` | `gate1Waived` | records that an openspec-lane epic was **deliberately activated without a passing Gate 1** (spec review); the value IS the reason, so a blank one is refused, and it is refused on a non-openspec epic. Read by the activation guard (see "Set the active epic"); pass it WITH `--status active` and one call waives and activates. Inverse: `--clear gate1-waived` re-arms the guard (a `--clear` in the same call as the activation also removes it before the check) |
| `--external-updated-at <iso>` | `externalUpdatedAt` | the **tracker's own** timestamp, never a local clock — an ISO-8601 date-time WITH a zone (`…Z`, `…+00:00`, or Jira's `…+0000`); a bare date, a zoneless time or an impossible date is refused |
| `--attribute-commit <sha>` | `attributedCommits` | **repeatable**, append-only, in landing order. Resolved at write time and stored as the FULL object name (`HEAD`, a short sha or an annotated tag records the commit it names now); a value that is not a commit in this clone refuses the whole invocation. A commit the array already holds (or one given twice in the call) is a **no-op**: exit 0, said on stderr, nothing written for it. Attributing a commit that turns a passing Gate 2 stale prints that, and names `--withdraw-commit` for lifecycle bookkeeping |
| `--withdraw-commit <sha>` | `attributedCommits`, `withdrawnCommits` | **repeatable**. Removes ONE occurrence (the last) of a commit this epic attributed and records why. Matched by commit IDENTITY where the value resolves — a full sha withdraws a legacy short entry of the same commit — and by exact spelling otherwise, so a legacy value that no longer resolves (`not-a-commit`, a commit this clone lost) stays withdrawable. The withdrawal records the stored entry removed. A `git reset` is a normal operation, so an attribution can outlive its commit; this is the only supported way to correct that. Refuses a sha the epic never attributed. |
| `--withdrawal-reason "<why>"` | `withdrawnCommits`, `withdrawnGateReviews` | Required by `--withdraw-commit` and by `--withdraw-gate-review`, and refused on its own; deliberately **not** `--reason` — that one is the disposition's, and sharing it made a withdrawal's reason silently become the reason the epic was delivered. |
| `--withdraw-gate-review <1\|2>` | `gateReview`, `withdrawnGateReviews` | **repeatable** — distinct gates are withdrawn together under the one reason. Withdraws a recorded gate verdict that does not belong on this epic, and records why with `--withdrawal-reason`. The WHOLE entry moves, `superseded` included, into `withdrawnGateReviews` — recorded, never erased. |
| `--outcome <o>` | `disposition` | `delivered\|killed\|superseded\|abandoned\|declined\|unreconstructable` |
| `--reason "<why>"` | `disposition` | required for every outcome except `delivered` |
| `--carried-to <epicId>` | `disposition` | where unfinished work went |
| `--correct-disposition "<why the recorded one was wrong>"` | `disposition` | corrects an agent-recorded disposition; keeps the prior one under `superseded` |
| `--deferral "<epicId>:<section>"` | `deferralAssertion` | **repeatable**; splits on the FIRST colon |
| `--declined-deferral "<what>::<why not>"` | `deferralAssertion` | **repeatable**; `::` separates, and a lone `:` still works |
| `--no-deferrals` | `deferralAssertion` | the explicit "there are none". Refused together with `--deferral` or `--declined-deferral` — "there are none" and "here is one" contradict, and nothing is written |
| `--review-mode <m>` | `reviewMode` | the epic's own review value, above OR below the lane's and the repo's (most specific wins; see `/pm:profile`). Also accepted by `add-epic` and `add-many` (batch key `reviewMode`) |
| `--model <role>=<model>[:<effort>]` | `model` | **repeatable**; the epic's model and effort for one job role (`plan\|implement\|test\|review\|mechanical\|rudimentary`). `haiku` takes no effort; every other model requires one. Setting one role leaves the others. Also on `add-epic` and `add-many` (batch key `model`: an array of the same strings, or a `{role: "model:effort"}` object) |
| `--clear-model <role>` | `model` | **repeatable**; removes one role's pair (`--clear model` removes every role) |
| `--verbosity <quiet\|verbose>` | `verbosity` | the epic's own report frequency. Also on `add-epic` and `add-many` |
| `--add-story "<title>"` | `stories` | **repeatable**; appends `{title, done: false}` |
| `--story <n> --done` | `stories[n-1].done` | 1-indexed |
| `--story <n> --wont-do "<reason>"` | `stories[n-1].disposition` | 1-indexed; the reason is REQUIRED |
| `--story <n> --correct-disposition "<why it was wrong>"` | `stories[n-1].corrections[]` | 1-indexed; reopens a story whose `done` or wont-do was recorded against the wrong index, keeping the original. May carry `--done` or `--wont-do` to apply the right mutation in the same call |

**`stories[]` in `state.json` is a 0-indexed array; `--story <n>` is 1-indexed.** Reading a position
off the file and passing it unchanged lands one story early (gh#176). A successful `--story` write
echoes the story it landed on, so an off-by-one is visible at once.

`--description` and `--notes` are DISTINCT and neither substitutes for the other: a description
says why the epic exists and what would make it worth revisiting; notes are a trail of what
happened. Collapsing them would lose one of the two readings. Stories used to be the only
free-text carrier an epic had, which is why four epics in the audit archived with "incomplete"
stories that were actually completion notes.

**Attribution is explicit and the engine infers it from nothing** — not the files a commit
touches, not an epic id in a message. `--attribute-commit` repeats because `parseFlags`
overwrites a non-repeatable flag on each occurrence, so two hashes would silently become one with
the order that gives the array its meaning destroyed. Catch up on work already in flight in
landing order, then attribute forward. The array is append-only, and **every attributed commit must
be reached by** a recorded Gate 2 `headSha` — equal to that head or an ancestor of it — whatever its
position; one the head does not reach reads as a stale verdict and refuses the archive. Through
0.43.0 only the LAST entry was compared, so an ancestor attributed after an uncovered descendant
read fresh. **Never attribute the commit that moves the change's directory (its `changeRoot`, as OpenSpec resolves it) into its archive.**

**The array is a SET read against the head, not a sequence** (gh#216). A catch-up of an earlier
commit appends an ancestor after its descendants, so the last entry is not the tip, and nothing the
engine reads depends on position: staleness compares every entry to the recorded head, integrity's
bookkeeping arm dates "the merge commit" by the latest commit, and the stale-Gate-2 remedy names the
head as "the attributed commit every other one is an ancestor of" and the base as "the parent of the
earliest attributed commit". Re-attributing the head to "repair" the order is unnecessary and is now a
no-op, because each commit is recorded once (gh#237).

**Commits made after a recorded Gate 2** (gh#205): a lifecycle commit a required task makes after the
gate (lessons routed by item 7, the task-list tick) has two wrong records if attributed blindly — it
stales the verdict, or the array silently omits a commit its own task list claims. The rule is
ordering: commit those before recording Gate 2 where you can; where you cannot, do not attribute
them (the one exclusion, extended). The engine cannot classify a commit, so when an
`--attribute-commit` flips a passing Gate 2 from fresh to stale it says so on stderr and names both
ways out — re-record Gate 2 if the commit changed the implementation, or
`--withdraw-commit <sha> --withdrawal-reason "<why>"` if it was bookkeeping. What this does not do:
record such a commit anywhere the engine reads — an unattributed bookkeeping commit stays a judgment
made in conversation.

**Every commit value is resolved when it is written.** `--attribute-commit`, `--withdraw-commit`
and `record-gate-review`'s two range bounds (below) resolve the typed value against this clone's object
database and store the full object name — so `HEAD`, a short sha or an annotated tag records the
commit it names at that moment. A value that does not resolve to exactly one commit refuses the
invocation and names every such value:

```text
conductor: --attribute-commit value "not-a-commit" does not resolve to exactly one commit in this repository's object database — not a commit, ambiguous, or absent from this clone. A recorded commit is resolved when it is written and stored as its full object name, so a value nobody can check is never recorded. Nothing was written.
```

`--withdraw-commit` is the exception that does not refuse: it resolves only to match by identity,
and falls back to exact spelling, because the records that most need withdrawing are the legacy
ones that no longer resolve. Stored values are never rewritten by a migration.

**`--attribute-commit` reads back what it wrote before it says `updated`.** If the sha is not in
`.conductor/state.json` when the command ends, it exits **1** and names the shas that are not
there instead of reporting success — because a verb that reports success for a write nobody can
find is worse than one that fails. `state.json`'s write path verifies its own bytes too, so this
holds for every verb; `--attribute-commit` checks again at the END of the command, after the
render that follows the save has had its own turn at the file.

**Ending an epic takes two halves in one invocation.** `--status archived` runs the archive gate,
which demands a disposition (`--outcome`, plus `--reason` unless the outcome is `delivered`) AND
a deferral assertion (`--no-deferrals`, or one or more `--deferral`/`--declined-deferral`). It
also refuses to archive an `openspec`-lane epic as `delivered` without a passing, non-stale
Gate 2, and demands `--carried-to <epicId> --reason "<which tasks moved>"` where outstanding work
remains. Every outcome other than `delivered` — `killed`, `superseded`, `abandoned`, `declined`
and `unreconstructable` — is exempt from the Gate 2 and handoff demands by design: the code was
never written, was thrown away, or the evidence of what happened no longer exists, and the
required reason already answers where the work went.

**The gate decides on the record the call writes, not the one it started from.** It runs after
every field write and `--clear` unset in the same invocation, so `--lane`, `--attribute-commit`,
`--add-story`, `--withdraw-commit` and `--story <n> --done` all count. Through 0.42.0 it ran first,
and one call could get past it: `--lane openspec --status archived --outcome delivered
--no-deferrals` on a `claude-code` epic with no Gate 2 archived it as a `delivered` openspec-lane
epic, while the same flags split into two calls were refused. The reverse held too:
`--story 1 --done --status archived …` was refused for the outstanding story that same call marked
done. It is now accepted. Leaving the openspec lane in the archiving call (`--lane claude-code
--status archived …`) is accepted as well, because two calls already got there. A refused call
also announces nothing. The sync-ignore tombstone clear, the rank clear and the `--clear` notes
print only once the write is going to happen.

**An update to an archived `delivered` epic may not break an obligation its archive met.** An
update that does not archive never reaches the gate, so on 0.42.0 `update-epic <id> --lane
openspec` on an archived `delivered` `claude-code` epic left a `delivered` openspec-lane record
with no Gate 2, and `integrity` named it nowhere. The engine now checks the Gate 2 demand and the
handoff demand before and after the call, one obligation at a time, and refuses where one that
was met now fails. The check runs when all three hold:

- the stored outcome is `delivered`, the only outcome with obligations;
- the call carries no `--status archived` (that call goes through the gate instead);
- the record will still be archived when the call returns. Either the stored status is `archived`
  and the call carries no `--status`, or the change directory is archived on disk. In the second
  case a non-archived `--status queued` or `--status active` does not help, because the render at
  the end of the call re-archives the epic whatever status it wrote.

An obligation that already failed is no ground for refusal, so `--notes`, `--link` and
`--priority` stay editable on a legacy record that never met it. It cannot hide a different one,
though. On an epic whose handoff already fails, withdrawing its only attribution is still refused
for the Gate 2 demand it breaks. A genuine unarchive, with nothing archived on disk to undo it, is
not refused. Real output, on an archived `delivered` `claude-code` epic whose disposition an agent
recorded:

```text
$ update-epic r8 --lane openspec --notes "moved to the openspec lane"
conductor: this update to 'r8' would break an obligation its archived 'delivered' record met, so nothing was written.
  broken: the Gate 2 demand — missing a passing Gate 2 (implementation review) verdict
  To make this change, record the disposition it implies. The invocation runs the full archive gate on the record it leaves:
  update-epic r8 '--lane' 'openspec' '--notes' 'moved to the openspec lane' --status archived --outcome <delivered|killed|superseded|abandoned|declined|unreconstructable> --reason "<why>" --correct-disposition "<why the recorded one was wrong>"
```

The message is its own, never the gate's `cannot archive …`, and the one runnable invocation is
the only line beginning `  update-epic `. It is built from the refused call's own tokens,
single-quoted for a POSIX shell:

- `--status` and every disposition flag (`--outcome`, `--reason`, `--carried-to`,
  `--correct-disposition`, the deferral flags) are dropped with their values. A dropped
  non-archived `--status` is said out loud, with the reason.
- It adds `--status archived --outcome <…> --reason "<why>"`.
- It adds `--correct-disposition` only when the recorded disposition is an agent's. An engine
  stamp (the migration's, the heal's) is replaced the ordinary way, and the correction flag is
  refused against one.
- It adds `<--no-deferrals | --deferral "<epicId>:<section>">` only when the epic carries no
  deferral assertion. It never prints a bare `--no-deferrals`, which is a claim and not a default.
- A value carrying a newline or another control character is not echoed. Its place shows
  `<re-enter this value>`, the refusal names the flag, and the invocation stays one line.
  User-supplied values on the `broken:` line, such as story titles, are JSON-quoted.

Filled in and run, that invocation goes through the full archive gate on the record it leaves, so
it cannot archive anything the gate refuses. Recording a passing Gate 2 before the lane switch
leaves the obligation met, and then no disposition is needed. The check compares against the record
just before the call, so it is a ratchet. On a record whose Gate 2 already failed, `--lane
claude-code` is accepted, and `--lane openspec` straight after is refused, even though that restores
the earlier record.

What this deliberately does not bind. Four paths can still leave an archived `delivered` record
failing an obligation with no gate involved, and refusing at any of them would falsify the record
or block unrelated work. The standing condition is held by the registered epic
`archived-delivered-gate2-regression-report`:

- `record-gate-review` recording a `fail`, or a `pass` whose `headSha` does not cover the
  attributions. A verdict is evidence.
- The archive-drift heal re-archiving an epic that genuinely left the archive and changed while
  open. The heal reflects disk.
- `remove-epic <receiver>` stripping `disposition.carriedTo` from an epic with outstanding work.
  The pointer would dangle otherwise.
- Unticking a task on disk, which is not a verb.

Also unchanged: `update-epic <id> --status queued` on an epic whose change is archived on disk
still prints `updated` while the heal leaves it `archived` (held by
`status-write-undone-by-heal-reports-updated`), and `add-epic`/`add-many` at `archived` stay
stamped, not gated.

**The two halves of a deferral are separated differently, because they are different shapes.**
`--deferral` splits on the FIRST colon and that is correct for it: its left half is an EPIC ID,
which cannot contain one, so `--deferral "t2:design.md § Deferred: the tricky part"` splits where
it must and the section keeps its colons. `--declined-deferral` has free text on BOTH sides and
there is no correct guess between them. First-colon truncated a `<what>` that carried one —
`"Set alwaysLoad:false to reclaim RAM:declined because X"` recorded `what: "Set alwaysLoad"`,
which reads as an instruction to DO the thing being declined, and rendered that way in
`PROJECT.md`. Last-colon is no better and arguably worse, since a reason is a sentence and
carries a colon more often than a short label does.

So it stopped guessing. `::` is the explicit separator, split on the FIRST one so a reason may
itself contain one; a value with a single colon behaves exactly as it always did; and a value
that is genuinely AMBIGUOUS — two or more colons with no `::` — is REFUSED, naming the remedy.
A value with NO separator at all is refused too: it used to record `reason: ""`, and the reason
is what distinguishes a deliberate decline from work nobody considered. Note the boundary
precisely — the refusal is about where `<what>` ENDS, not about whether the reason is empty. A
trailing separator (`"a label:"` or `"a label::"`) is unambiguous, so it is accepted and still
records an empty reason. A refusal costs one re-run; the silent truncation it replaces corrupted
the record that dispositions exist to preserve, and stayed live in a repo because its author
correctly would not hand-edit `state.json` to fix it.

**A reference a disposition stores must name a real, OTHER epic.** `--carried-to` and the EPIC
half of each `--deferral` are validated BEFORE the archive gate decides, and each refuses — writing
nothing, and naming which — when the id is:

- **empty** — an assertion that claims a reference and then declines to say what it points at is
  not the sayable form of "there are none";
- **unknown** — no epic in the record carries that id, so the work would be recorded as handed to
  nothing;
- **the archiving epic itself** — an epic cannot hand work to itself; that is the record that just
  ended, and it SATISFIES the handoff obligation while conveying nothing, which is exactly what
  that gate exists to stop.

It binds wherever the reference is SUPPLIED, not only where the handoff is demanded: a receiver
named alongside `--outcome killed` is still a claim about where work went, and a false one is no
less false for the company it keeps. The `--deferral` ARTIFACT-SECTION half may be empty and this
change keeps it that way; `--declined-deferral`'s `<what>` is free text and never an epic id, so
none of this reaches it. `integrity` reports the two shapes a write-time refusal cannot reach — a
self-reference and an empty id already on disk — see `/pm:status`.

**These three flags are refused outside an archive, rather than silently dropped.** A deferral
assertion is written only inside the archive transition, so supplying `--deferral`,
`--declined-deferral` or `--no-deferrals` on any other invocation computed the assertion, threw
it away, and printed `updated` — reporting a write that did not happen, in the project's own
record. It now exits non-zero, writes nothing, and names both paths: `--status archived --outcome
<outcome> --reason "<why>"` to record one for the first time, and a re-run of the archive with
`--correct-disposition "<why the recorded one was wrong>"` alongside the corrected flags to
replace one already recorded (detailed below). Naming that second path is the whole fix: it
already overwrote the assertion cleanly, and was merely undiscoverable, so a refusal that points
at it was enough — no new mechanism was needed.

**The disposition flags share that refusal.** `--outcome`, `--reason` and `--carried-to` are
recorded only inside the same archive transition. Supplied without `--status archived` they were
dropped while the command reported that every supplied value was already held — false, and the
epic carried no disposition. Same refusal, same position (before anything is loaded or written);
`--correct-disposition` keeps its own. Real output, on an unarchived epic:

```text
$ update-epic e1 --outcome killed --reason no
conductor: --outcome, --reason are recorded only when an epic is ARCHIVED, and this invocation does not archive 'e1' — nothing would have been written.
  To record one: add --status archived --outcome <outcome> --reason "<why>".
  To CORRECT one already recorded: re-run the archive with --correct-disposition "<why the recorded one was wrong>" alongside the corrected flags.
```

An engine-written disposition — the migration's stamp, the archive-drift heal's — may be REPLACED
by an agent recording a real one. Another agent's recorded judgment may not: re-running the verb
is refused, because replacing a judgment somebody made is exactly what a disposition exists to
prevent.

**A wrong record is corrected, never overwritten.** `--correct-disposition "<why the recorded one
was wrong>"` is the one way past that refusal, and it costs three things rather than none:

- It is **deliberate** — never reachable by re-running the ordinary verb, and refused outright
  when there is no agent-recorded disposition to correct (an engine stamp is replaced the
  ordinary way; an epic with no disposition has nothing to supersede).
- It is **self-describing** — the flag's value IS the justification, required by the flag's own
  shape, and it is kept on the record.
- It is **non-destructive** — the prior record survives verbatim under `superseded`, and every
  surface renders `· corrected (was <prior outcome>)` beside the new one, so a correction is
  distinguishable from an original by anyone reading afterwards. One level deep, exactly as
  `record-gate-review` caps its own nest: the prior record's own `superseded` is dropped, its
  `correction` string kept.

That is disclosure rather than authority, and it is deliberate. The engine cannot gate on WHO
corrects: an agent's record carries no identity by construction — absence of `recordedBy` is
what marks a record as an agent's — so "only the agent who recorded it may correct it" would be
unenforceable rather than strict. What it can require is that a correction leave evidence that a
correction happened. It is also not time-boxed: a wrong `delivered` noticed next week is exactly
as false as one noticed in the same minute, and the alternative — no verb at all — is a
hand-edit of `.conductor/state.json`, on the terminal record.

```bash
update-epic <id> --status archived --outcome <the one you meant> --reason "<why>" \
  --correct-disposition "<why the recorded one was wrong>"
```

Every other archive demand still applies to a correction: the required reason, the Gate 2
demand, the handoff demand, and the deferral assertion (already-recorded assertions satisfy it).

The id is positional. Parent/status/lane/link changes are validated like `add-epic` (no
self-parent, no cycle, known status, known lane, `--link`'s epic must be a known epic id). On an
unknown id, or any invalid flag value, it exits non-zero and writes nothing — including an
unrecognized flag name, which used to silently no-op and print a false "updated" success, and an
unquoted multi-word value: `update-epic e1 --title My Title`<!-- pm:refused extra-positional --> stored `My` and now refuses `'Title'`
as an extra argument, with a hint to quote the whole value. Both refusals happen before dispatch
and apply to every verb on this page — see "The command line" above.

**`--lane` re-routes an epic in place, and `--plan` attaches a plan to one created without
one.** Both were settable only at creation, so the sole correction for a mis-routed epic was to
remove it and register it again — discarding its start time, its gate verdicts, its links and
its stories along the way. Both are in-place field writes: the epic keeps its position in
`state.epics[]` and every other field it carries.

**`--link` APPENDS.** Supplying a link ADDS it to the epic's recorded links; omitting `--link`
entirely leaves existing links untouched. A link's IDENTITY is its **type and its target** — the
reason is the part a reader acts on and is not part of the identity — so:

- a new `(type, target)` is appended;
- a repeat of an already-recorded `(type, target)` **updates that entry's reason in place**,
  keeping its position. It never produces a second row: two relationships of the same type
  between the same pair of epics are one relationship, and a record listing it twice disagrees
  with itself;
- a repeat matching type, target **and** reason changes nothing, and the command says so rather
  than reporting the record was updated.

It used to REPLACE the array wholesale, which made recording a second relationship silently
discard the first: three separate `update-epic --link` calls, each adding one edge, dropped seven
existing annotation edges. They were recovered from git, which is not a recovery path that always
exists.

**To EMPTY an epic's links, say so: `--clear-links`.** `--link` with no value used to do it by
accident — it is a repeatable flag, so a bare `--link` parsed as one non-string element, was
filtered away, and replaced the array with an empty one while printing "updated". That spelling
now exits non-zero and points here. `--clear-links` takes no value.

**`--clear-links` and `--link` combine in ONE invocation**, and that combination is how a
malformed link is repaired: it clears, then supplies, in a single atomic write.

```bash
node "$ENGINE" update-epic <id> --clear-links \
  --link "depends-on:<id>:<why>" --link "relates-to:<id>:<why>"
```

They were mutually exclusive, which would have left the repair as two writes with a zero-link
window between them — and a rejection on the second write would leave the epic with no links at
all.

**`--clear <field>` unsets a field whose absence is a legal state**, one flag for the whole set
rather than a new flag per field. It names fields by the spelling you read in this document — the
FLAG, not the internal state key: `--clear plan`, never `--clear planPath`. It is repeatable,
clearing one field leaves every other field untouched, and clearing a field that is already
absent exits zero reporting that nothing changed.

A field is clearable when its `EPIC_FLAGS` row declares `nullable: true`; a field deliberately
left set-only carries its reason on the same row, and `--clear` refuses it by quoting that
reason. `links` is one of those: `--clear-links` is its clearing form, for the atomicity above.
`notes` is another — it is an append-only trail, so removing an entry would edit history.

**Clearing a field whose absence costs more than the field says what it costs.** Seven of the nine
carry such a note — the ones pointing at another record, at a file on disk, or at a dial:

- `--clear parent` — the epic leaves the hierarchy. `plan-hierarchy --parent <that id>` stops
  batching it and it renders at the top level. Re-attach with `--parent <id>`.
- `--clear external-url` — that URL is the **PRIMARY dedup key** the inward sync procedure matches
  on, so the linked item can be mirrored again as a NEW epic on the next `/pm:sync`. Clear it only
  when the epic is genuinely no longer mirrored.
- `--clear external-id` — the **FALLBACK half** of the same key, compared only when neither side
  carries a URL. So clearing it re-opens the same re-mirroring for a URL-less linked item, and it
  is a different exposure from the one above rather than the same one said twice. Re-attach with
  `--external-id <key>`.
- `--clear plan` — the epic stops CLAIMING that plan, so `sync`'s rung 1 no longer skips the file
  and the next run registers it as a NEW untriaged epic. **No sync-ignore tombstone is written**,
  deliberately: `remove-epic` tombstones because the epic is GONE, whereas this epic survives and
  clearing may well mean *let sync find this plan's real owner*. Re-attach with `--plan <path>`.
- `--clear spec` — the same, for a design document: the epic drops out of that document's coverage
  count in `verify-specs` and the file reads as unclaimed. No tombstone, for the reason above.
- `--clear review-mode` — the epic stops carrying its own review value and falls back to its
  lane's, then the repo-global dial (`set-review-mode`), which may be **higher or lower** than the
  value it held. There is no de-escalation guard any more, so nothing complains either way;
  the `profile` verb, pointed at this epic, shows where the value now comes from. Re-set it with `--review-mode <mode>`.
- `--clear verbosity` and `--clear model` — the same fall-through for the epic's verbosity and for
  every model role. `--clear-model <role>` drops one role only.
- `--clear created-at` — the registration date returns to **absent**, which the schema reads as
  UNKNOWN and never as today. `recover-created-at` will attempt it again from this checkout's git
  history on its next run, and it never overwrites a date that is present — so **clear, then
  recover** is the correction path for a date the recovery got wrong (an id reused after a
  `remove-epic`, a wholesale `state.json` rewrite, a `filter-branch` or a subtree split). There is
  deliberately NO SETTING FORM — no flag that writes the field — because a registration date the
  party whose record it is simply asserts would be provenance nobody evidenced. `touchedAt` is the sibling case and is
  **not** clearable — the engine re-stamps it on the next write that changes the record, so
  clearing it answers no question.

Each prints its consequence on stderr when a value was actually removed — same shape as the rank
clear and the archived-claim clear. A clear of an already-absent field prints nothing, because
there was no removal to have a consequence. `--clear description` and `--clear external-updated-at`
carry no such note.

## Stories — decomposition at registration, and the third state a checklist needs

`--add-story` is **repeatable and available on `add-epic` and `add-many` as well as
`update-epic`**, so an epic's milestones land in the SAME write as the epic:

```
add-epic --id deploy-pipeline --lane superpowers \
  --add-story "Build the image" --add-story "Cut over staging DNS" --add-story "Retire the old worker"
```

An `add-many` batch entry carries a `stories` array of the same thing — plain titles, or
`{"title": "...", "done": true}` where a milestone is already behind you. Measured cause: with
stories addable only one `update-epic` call at a time AFTER registration, 91.7% of epics in a
108-epic audit had none at all.

**`--wont-do` is how a story ENDS without being done.** A story's `done` boolean holds two
states and the record needs three — open, completed, and *deliberately not being done*.
Deletion is not the third state: removing the row destroys the evidence that the work was ever
projected, which is exactly the history an archived epic's reader needs. So the row and its
title always survive, and only the terminal state differs:

```
update-epic deploy-pipeline --story 3 --wont-do "old worker was decommissioned by infra instead"
```

The reason is required — a terminal state with no recorded why reproduces the original problem
one level down. A disposed story is refused a second disposition and cannot be ticked `--done`
afterwards; a story already `--done` cannot be dropped. A disposition written against the wrong
story is undone with `update-epic <id> --story <n> --correct-disposition "<why it was wrong>"`: the
story reopens, and the prior `done` or disposition is kept under `stories[n-1].corrections[]` with
the reason and a timestamp (append-only; a story with nothing recorded has nothing to correct).

A disposed story leaves **both** sides of the progress ratio, exactly as a `<!-- pm:lifecycle -->`
task does: `3/3 stories · 2 disposed`, never `5/5` (which would claim completion for work nobody
did) and never `3/5` (which would leave the archive gate refusing forever with no honest key).

> **Stories and a task source count TOGETHER.** An epic's progress is the sum of its inline stories
> and its checkbox source (a plan file, or an openspec change's `tasks.md` — the ARCHIVED one once
> the `openspec-archive-change` skill has moved it); neither hides the other, so adding a story to an epic that has a
> `tasks.md` leaves every task counted (the ratio then reads `items`). Where both parts hold open
> work, the archive refusal names each part's remedy and says BOTH must be done — `--story <n>
> --done` / `--wont-do` for the stories, ticking or the `<!-- pm:lifecycle -->` declaration for the
> tasks — or `--carried-to` for the whole remainder.
>
> **There is no new archive refusal here.** The gate already refuses `--outcome delivered` while
> any work is outstanding, and it counts inline stories along with any task source — so an
> epic with an unticked story has been blocked since that gate shipped. What was missing was a
> way past it that tells the truth: the refusal's other remedy, the `<!-- pm:lifecycle -->`
> marker, cannot be written on an inline story at all (there is no task source), leaving only
> `--carried-to`, which names a receiving epic for work that was dropped rather than moved.
> That is the fabricated record the refusal itself warns against. `--wont-do` is the honest key.


---

## Order equals by hand — `reorder`

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" reorder <id> <id> <id>
```

Sets the **manual rank** of one whole priority band: the ids you pass, in the order you want
them, top to bottom. Ranks are rewritten dense `1..N` on every call.

**Rank is the LAST sort key.** The layering is `dependencies (hard constraint) → priority
(merit) → rank (tie-break)`. Its job is the tie that today falls through to alphabetical order —
three undifferentiated P1s sorting by id reads as if it meant something, and it does not. A rank
that outranked a dependency would just re-create the starvation inversion with a number
defending it, and one that outranked priority would make the priority field decorative.

**It takes the WHOLE band and refuses a partial one.** That is what keeps the numbering
contiguous by construction rather than checked afterwards, and it is why there is no per-epic
`--rank` flag: one-at-a-time reordering is tedious, and racy — two agents each setting one rank
produce a numbering neither chose. A refusal names exactly which epics were left out.

Also refused, writing nothing: a duplicate id, an unknown id, an archived id (ranking finished
work orders a band nobody reads), ids spanning two priority bands, and an empty invocation.

Around the edges:

- **A newly registered epic has no rank** and sorts *after* every ranked epic in its band — it
  does not jump a deliberate order because its id happens to sort first. Re-run `reorder` to
  place it.
- **`update-epic --priority` clears the epic's rank** (with a notice on stderr) when the band
  actually changes. A placement among one band's peers is meaningless among another's, and
  carrying the number across would collide with the destination band's own numbering.
- **`remove-epic` leaves a gap** in the numbering. Harmless — a gap changes no ordering — and the
  next `reorder` closes it.
- `rank` is not `order`: `order` sequences stories *inside* an epic. Different container,
  different question.

## Remove an epic — `remove-epic`

The only prior recovery from a mis-registered epic was a raw `git checkout` on `state.json`.
`remove-epic` hard-deletes an epic (recoverable only via git history — there is no in-app undo,
by design: this replaces the git-checkout workaround, it doesn't add a softer one):

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" remove-epic <id> [--cascade]
```

- **Every dangling reference is cleaned up automatically** — not just `links[]`. Any other
  epic's `links[]` and `parent`, a disposition's `carriedTo` handoff (including the one on a prior
  record a correction kept), a deferral assertion's
  `deferrals[]`, a release's `deferred[]` and the active pointer are all swept, and the command
  reports where each reference was held — a dangling reference is worse than a silently smaller
  graph. (A `deferred[]` entry left behind used to render in `PROJECT.md` as a deferral pointing
  at nothing.) `integrity`'s `dangling-epic-reference` check reads the same declaration, so it
  reports any that a hand-edit leaves behind.
- **Blocked while a detour-stack frame names the epic.** A frame is control state rather than a
  record: dropping it would discard a paused epic's resume path, and keeping it would leave
  `/pm:resume` popping a frame that names nothing. Resume or pop the detour first — or, where the
  paused epic is not coming back, end the pause with `drop-detour <paused epic> --reason "<why>"`.
  The refusal names both exits, and the drop-detour one always names the epic the frame PAUSES, which
  is the only id that verb accepts.
- **Blocked by default if the epic has any descendants** (`parent: <id>`, walked recursively —
  children, grandchildren, etc.). The command prints a short `(id, title, lane/priority/status)`
  table of the parent plus every descendant at any depth and exits non-zero — reassign or remove
  the descendants first, or pass `--cascade` to remove the epic and *all* of its descendants
  together in one atomic write. The preview table and `--cascade`'s actual blast radius always
  agree — a human confirming from the table is confirming the real deletion set, not just the
  direct children.
- **`--cascade` takes no value, in either spelling.** `remove-epic p --cascade true`<!-- pm:refused extra-positional --> used to be
  accepted; now `true` is an extra argument
  (`conductor: remove-epic takes <id> — 'true' is an extra argument it does not read. Nothing was written.`
  then `--cascade takes no value.`), and `--cascade=true` is refused naming `--cascade`. Write
  `--cascade` on its own.
- **`--cascade` is a real "delete N epics" action** — before you run it, show the human the table
  the blocked attempt printed and get explicit confirmation. The engine has no interactive
  prompt of its own; that confirmation step is the agent's job, not the CLI's.
- If the removed epic was `.active`, the pointer is cleared automatically.
- **A removal now survives the next `sync`.** Removing an epic that claimed a source artifact
  (its `planPath` or its `specPath`) records a `syncIgnore` tombstone for that path, over the
  whole `--cascade` set and not just the named epic — previously `remove-epic` bought you only
  until the next sync, which re-registered byte-identical ids within the hour. The tombstone is
  inspectable in `.conductor/state.json` and reversible by the action that contradicts it:
  attaching that artifact to an epic (`update-epic <id> --plan <path>`, or `--spec` for a design
  document) clears it. The message names the flag for the field the path came from.
- **A `specPath` tombstone is inert, and deliberately so.** `sync` scans changes and plans, never
  a spec root, so nothing would re-register a design document anyway; and `verify-specs` does not
  read `syncIgnore`, because `specPath` is many-to-one — removing one of six epics drawn from a
  design must not make that design read as deliberately uncovered while five epics still cover
  it.

## Set the active epic — `set-active` / `clear-active`

The top-level `.active` pointer (what the briefing's "NOW" line reads) has its own verbs — never
hand-edit `state.json` for this:

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" set-active <id>     # make <id> the active epic
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" clear-active        # no active epic
```

`set-active <id>` (positional id) sets `.active = <id>` **and** the epic's `status: "active"`
together, demoting any previously-active epic to `queued` — so the pointer and status can never
disagree. It rejects an unknown or archived id. `update-epic <id> --status active` keeps them in
sync too (it sets `.active`), and moving the active epic off `active` clears the pointer.

**The Gate 1 activation guard.** Gate 1 (spec review) is recorded by `record-gate-review` and gates CODE, so an
openspec-lane epic may not be moved INTO `active` while its change is on disk (its directory, `changeRoot` from `openspec status --change <id> --json`) and it
holds no passing Gate 1 verdict (absent, `fail` or withdrawn). It binds the transition, not the state: an epic
already active is never refused, and an epic with NO change on disk is pre-propose (activating it is how the
change gets written) and is never refused. Doors: `set-active`, `update-epic --status active`, and
`add-epic` / `add-many` creating at `active` (these refuse; `add-many` refuses the whole batch). `push-detour`
and `pop-detour` print a warning instead of refusing, because refusing would leave no route to set work aside.
The refusal names `record-gate-review <id> --gate 1 --verdict pass --artifact <path>` and the deliberate way
past it, `update-epic <id> --status active --gate1-waived "<why>"`. A STALE Gate 1 is not refused here;
`integrity` reports it (`gate1-verdict-stale`). The engine has no "apply started" event, so activation is the
nearest mechanical door; the `openspec-apply-change` skill itself is OpenSpec's and is not intercepted.

**Moving the pointer off an epic that owes a reconcile warns and keeps the obligation.** Every verb
that moves `.active` — `set-active`, `clear-active`, `update-epic`, `add-epic`/`add-many` creating
an active epic, and `pop-detour` (off the detour) — prints this after its save; `push-detour`
parking the epic is the one exemption. The guard blocks again as soon as the epic is active:

```text
conductor: 'p' is no longer the active epic and still owes a reconcile against 'd' — the obligation is kept, and gate-guard blocks edits again when it is active. Answer it with `record-reconcile p --detour <detourId> --verdict valid|invalidated`.
```

Through 0.43.0, `clear-active` or `set-active <other>` silently erased the obligation.

## Grant epic-level autonomy — `set-autonomy`

Before an epic can run unattended through phase transitions and destructive actions, it needs a
preflight scan (see the `conductor` skill's "Epic-level autonomy — the preflight scan" section)
and the user's recorded answers.

```bash
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" set-autonomy <id> \
  --preauthorize "drop-scratch-table:reviewed, safe to drop" \
  --context "staging DB only, no prod access" \
  --level autonomous
```

`--preauthorize`/`--context`/`--notify` are repeatable and additive — re-running `set-autonomy`
APPENDS, it never clobbers prior entries. `--level` replaces (default `"off"` — today's
behavior, unchanged). `PROJECT.md` and the session brief mark an autonomous epic with 🤖.

The rules block carries its `## Epic-level autonomy` section (the decision rule) only while a non-archived
epic has an autonomy record, at any level. The FIRST `set-autonomy` adds the section to the managed block and
prints one line saying so; a session that loaded the block earlier does not have it, and `rules` prints it.
Archiving or removing the last holder retires the section, and un-archiving restores it.

## Record a gate verdict — `record-gate-review`

A gate review is recorded against the epic with the evidence a later reader can
check, as FIELDS rather than as prose in a note:

```bash
# Gate 2 — the IMPLEMENTATION review: its evidence is the commit range
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" record-gate-review <id> \
  --gate 2 --verdict pass|fail \
  --base-sha "<a>" --head-sha "<b>" --reviewer "<identity>"

# Gate 1 — the SPEC review: its evidence is the artifacts it read, by path
node "${CLAUDE_PLUGIN_ROOT}/scripts/conductor.mjs" record-gate-review <id> \
  --gate 1 --verdict pass|fail \
  --artifact "<changeRoot>/proposal.md" \
  --artifact "<changeRoot>/specs/<cap>/spec.md" --reviewer "<identity>"
```

`<changeRoot>` is the change's directory as OpenSpec resolves it (its `changeRoot`; by default `openspec/changes/<id>`).

`--artifact` takes a file OR a directory. A directory (e.g. `--artifact "<changeRoot>"`) is digested recursively over
its files in sorted order, so adding, removing or editing any of them reads the verdict `⚠ stale`; the change's top-level
`tasks.md` is a progress ledger and stays exempt. A directory with no digestable file records no digest and reads
`unverifiable`.

**A Gate 1 `pass` is refused while the change it names fails OpenSpec's strict validation.** When an `--artifact` lies inside
a live change directory (an absolute path is read relative to the repo), or a range-only pass names no artifact and the epic has a
live change of its own (a change directory named for the epic id), and the project has `openspec/config.yaml`, the engine runs that validate itself, unpiped, and
reads its EXIT STATUS: a non-zero exit refuses the verdict, prints validate's output (capped) and writes nothing. (Piping validate (`... | tail -1`) reports `tail`'s status and hides the failure; that is how a Gate 1 was once recorded against a
spec that did not validate.) Where validate cannot be run or answered (no `openspec` on PATH, a timeout, a signal) the check is
skipped, never treated as a failure. A Gate 1 `fail`, a Gate 2 verdict and artifacts outside a live change are not checked. The
run is local and read-only, and validate is spawned with telemetry disabled (`OPENSPEC_TELEMETRY=0`, `DO_NOT_TRACK=1`), so pm opens no network connection of its own.

`--base-sha`/`--head-sha` record the commit range the review actually covered, and `--reviewer`
records who (or what) performed it. A review of `a..b` on an epic that later shipped `b..c` used
to be byte-identical in `state.json` to one that covered everything; recorded as fields, the two
are distinguishable without reading prose, and the range is what later tells a covering verdict
from a stale one.

**Both bounds are resolved when recorded.** `--head-sha HEAD` stores the commit HEAD was at that
moment, in full. A bound that is not a commit in THIS clone refuses the whole invocation — `root`,
or a sha from a clone that does not hold the reviewed range:

```text
conductor: --base-sha/--head-sha values "1111111111111111111111111111111111111111", "2222222222222222222222222222222222222222" do not resolve to exactly one commit in this repository's object database — not a commit, ambiguous, or absent from this clone. A recorded commit is resolved when it is written and stored as its full object name, so a value nobody can check is never recorded. Nothing was written.
```

So a clone that does not hold the reviewed commits cannot record a range over them — after a
squash-merge that is any clone without the `presquash/*` tags (one cloned without tags, or with a
single branch only, for instance). Record Gate 2 from the authoring clone before the squash-merge,
or fetch the `presquash/*` tags first.

**Fresh means the head reaches EVERY attributed commit.** A verdict reads `⚠ stale` on every
surface, and refuses a `delivered` archive, when any attributed commit is not equal to or an
ancestor of `headSha` — including a head on an unrelated branch, which reaches none:

```text
conductor: cannot archive openspec-lane epic 'e' — its passing Gate 2 reviewed up to 87886d787d1182cec964bdddfdb21aeb58d32e13, which does not reach the commit(s) attributed to this epic: 1b27861d8a50e310ff9f8f0e82574c9d187dd4f9. Re-review the full range and record it, or correct the attribution.
```

A legacy value stored before write-time resolution that is not a hexadecimal commit name (`HEAD`,
`not-a-commit`) is never resolved at read time and always reads stale; `integrity`'s
`recorded-sha-the-repository-cannot-resolve` check names it. A hexadecimal value this clone does not
hold reads `unverifiable`, as before.

**A `pass` requires evidence, and WHICH evidence depends on the gate.** Gate 2 requires both
shas. Gate 1 requires `--artifact <path>` (repeatable) instead: Gate 1 is the spec review and runs
*before* the `openspec-apply-change` skill, so at the moment its verdict is truthful there is no implementation range
in existence — demanding one produced a required field satisfiable only with a value of the wrong
kind, and the artifact commits that got typed into it then read as an implementation range to
every consumer that treats the field as one. A Gate 2 `fail` requires both too (a failing retrospective review still covered a range; the refusal names the missing flag), while a Gate 1 `fail` may omit them. A Gate 2 `fail` recorded without a range before this rule still loads unchanged.

The sha pair is still ACCEPTED on Gate 1, so every invocation that worked before still works and
every verdict already recorded still loads — but a Gate 1 pass carrying a range and no artifacts
says so on stderr. `--artifact` is accepted on Gate 2 as well; what differs between the gates is
only what a *pass* requires. Paths are stored as given. **A Gate 1 verdict also records a sha-256 of
each artifact it could read, as `artifactDigests` beside the unchanged `artifacts` list** (Gate 1
only — Gate 2's evidence is its commit range). The engine computes it; no flag accepts one. Amend a
reviewed artifact afterwards and the rendered Gate 1 cell reads `⚠ stale`; an artifact unreadable
at record time gets no digest (said on stderr) and reads `⚠ unverifiable`; a verdict recorded before
digests existed renders as it always did (never stale, never `⚠ unverifiable`) — absence of evidence is
never staleness. A live change's `tasks.md` is a progress ledger: listed, never digested, so ticking a
checkbox does not stale the verdict. The `openspec-archive-change` skill moving the
change under `archive/` is not an amendment: a recorded `<changeRoot>/<file>` path is found under
its archive directory. Gate 1 staleness is a signal on `/pm:status` and the brief; it does not
block an archive (only Gate 2 does). A verdict is corrected by RECORDING IT AGAIN — the write
supersedes and the prior entry stays readable under `superseded` — so there is deliberately no flag
that edits an artifact list out from under a recorded verdict.

Verdicts recorded before these fields existed carry a free-text `note` instead. They load
unchanged and are reported as carrying no checkable evidence — never deleted, never rewritten,
never mined for a range by parsing that note.

**A verdict records on ANY lane.** `record-gate-review` used to refuse a non-`openspec` epic by
name, which left pm telling every lane to run reviews while it could record the verdict for
exactly one of them — `set-review-mode` is lane-agnostic and its own table names "a Superpowers
task review". The consequences were the same defects this section already describes, displaced by
one lane: the commit range became prose in an epic's notes, which nothing compares, so a
non-openspec verdict could never read stale; `integrity` keys off `gateReview` and could not see
it; and silence was indistinguishable from reviewed-and-clean.

**The archive gate is UNCHANGED and stays openspec-only.** Recording evidence must not create an
obligation where none existed: a `claude-code` epic with no verdict archives exactly as it always
has, and one carrying a stale verdict archives too. What a non-openspec lane gains is a place to
put a review it actually ran — rendered in `PROJECT.md`'s Gate reviews table and the briefing
alongside every other — not a new gate it must satisfy.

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
