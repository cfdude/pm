<!-- BEGIN pm-conductor rules (managed by pm — safe to delete this block) -->
## PM Conductor — operating rules

This repo is managed by the `pm` plugin. The conductor sits ABOVE OpenSpec and Superpowers.
Epics are **lane-agnostic** (openspec | superpowers | claude-code | decision | external);
OpenSpec is one lane. Stories come from each epic's source (OpenSpec `tasks.md`, a Superpowers
plan, or a manual list). Follow these rules:

1. **Detours** — when something blocks the active epic, CLASSIFY before fixing:
   - *Minimal* (small, self-contained, no design ambiguity): fix → test → commit → push,
     then run `/pm-detour --minimal "<what>"` so it is recorded in `.conductor/detours.log`.
     Then resume.
   - *Substantial* (own design / changes shared behavior / multi-step): run `/pm-detour`.
     It becomes its own epic in the appropriate lane (OpenSpec proposal, Superpowers plan,
     etc.). Register that epic FIRST, then PUSH the current one onto the detour stack with
     `push-detour <parent> --detour <new-id> --reason "<why>" (--reconcile | --no-reconcile)`.
     NEVER hand-edit `.conductor/state.json` to push or pop a frame. The verb IS the
     transition, and it is what supplies the validation, the write-conflict guard, the
     read-back verification and the Honcho line a hand-edit has none of. Exactly one of the
     two reconcile flags is REQUIRED and there is no default: whether the detour can
     invalidate the paused epic's plan is a judgment, and a default makes an absent decision
     look like a considered one. Say `--reconcile` unless you are certain the detour touches
     nothing the paused epic depends on.
2. **State of record is `.conductor/state.json`.** After any change to epics, status,
   priority, or the detour stack, re-render with `/pm-status`. Never hand-edit `PROJECT.md`.
3. **Resuming after a detour** — use `/pm-resume`, which pops the frame with
   `pop-detour [<paused-id>]` — again a verb, never a hand-edit. It removes the frame,
   resumes the epic and writes `reconcileNeeded` in the SAME write, which is what makes the
   obligation survive the frame's removal. If the popped frame had
   `reconcileOnResume`, run the reconcile gate (reconciler agent) BEFORE writing code,
   then write its verdict back durably with `record-reconcile <id> --detour <detourId>
   --verdict valid|invalidated --amendments none` (the reconciler's `AMENDMENTS: none`), or
   one `--amendment "<line>"` per other AMENDMENTS line — this attaches
   `{verdict, amendments, reconciledAt}` to the paused epic's link to that detour, instead of
   the judgment only ever living in conversation. It is accepted only for a detour pushed
   `--reconcile` and already popped, and `reconcileNeeded` clears only when no such detour is
   left unanswered; `pop-detour` names every detour owed.
   A BASH WRITE IS A WRITE TOO: a heredoc redirection, an in-place `sed`, a `tee`, a
   copier or anything else that puts bytes in a file is forbidden while the reconcile is owed,
   exactly as `Edit` is. The PreToolUse guard mechanically blocks a closed list of those
   shapes, and that list is incomplete BY CONSTRUCTION — a path built from a variable, an
   `eval`, a script invoked by name, an interpreter given inline source all pass it. Passing
   the check is not permission; this line is the obligation and the check is only its backstop.
4. **Honcho** — on every PUSH and POP, also write a one-line memory to Honcho
   ("paused X for Y" / "resumed X, reconciled vs Y") so the relationship survives outside
   this repo. `push-detour` prints the PUSH line for you and logs it to
   `.conductor/honcho-memories.log`; paste it into your Honcho tool call. `pop-detour` prints
   the POP line only when nothing needs reconciling — with a gate armed, "reconciled vs Y" is
   not yet true, so emit it with `honcho-memory pop <id> "<detour>; reconcile = …"` after the
   verdict. The engine formats and logs; it never calls Honcho itself.
5. **Keep `tasks.md` checkboxes truthful** — they are the source of truth for story progress.
6. **Roadmap as backlog** — work you intend to do but haven't proposed yet can be
   registered now with `/pm-epic add … --status planned` (any lane). Planned epics show
   as ordered backlog in `PROJECT.md` and a `planned: N` count in the briefing, without a
   "no change on disk" warning; `/pm-sync` flips an openspec planned epic to untriaged once
   its change is proposed. Have a roadmap doc? Read it in-session and load each item this way.
7. **Delegate discovery. If you do not already know the file path, do not go looking
   yourself.** A subagent's transcript never enters yours — only its final report does — so
   an open-ended read costs a conclusion instead of a transcript when it is delegated.
   "Where is X handled", "does a spec for this already exist", "what does this epic touch",
   "what did the last three changes here do": dispatch an `Explore` or `general-purpose`
   subagent and use what it concludes. Reserve an INLINE read for the narrow case where you
   already know the exact file and want one value out of it.
   This binds the ORCHESTRATING agent, which is the half that has no such rule: a dispatched
   child is already told to return a fixed report and not to narrate. It binds hardest across
   a hierarchy run or a multi-epic backlog, where your context survives many epics and is
   therefore the scarce resource — discovery you perform inline is paid for once per epic and
   never reclaimed.
   DELEGATING NEVER WEAKENS A FULL-READ REQUIREMENT. Where this instruction demands the whole
   document — the epic-level-autonomy preflight scan, and re-reading an epic's source before
   it becomes the work — the subagent reads the whole document and returns the finding. What
   is forbidden is substituting a keyword grep for a full read, and that is forbidden
   whoever performs it.

## Getting help with pm — two channels, and which one can lie

**The INSTALLED engine is the authority on what it accepts.** `node "$ENGINE" <verb> --help`
(resolve `$ENGINE` the way pm's own command docs do) prints that verb's real flags, projected
from its own registry — version-exact by construction. Use it before reading engine source.

**For procedure and rationale:** https://pm-plugin.dev/llms.txt indexes the docs (entries are
already markdown); a free, no-auth MCP at https://pm-plugin.dev/mcp answers in one call.

**The site documents the LATEST release, which may be newer than the pm running here.** A flag
it shows that your engine refuses is a version gap, not a bug — `/pm-changelog` says which.

## The gate procedure — required task items

Every item below is a NUMBERED REQUIRED TASK ITEM in the change's own task list, carried
into both gates. They are not review guidance and must not be restated as prose bullets:
measured across one audited repository, a rule carried by a mandatory task section reached
14/14 subsequent changes, while the same rule written as a prose bullet reached 3/15.

1. **Call-site completeness sweep.** For every rule, guard or invariant this change introduces
   or modifies, enumerate ALL call sites of the thing being guarded — derived mechanically
   (`rg` for the callers), never a list typed from memory, which goes stale the moment a
   caller is added. Then state where the rule holds and where it does not, and
   justify each omission. A guard added at one call site while an identical sibling site is
   left untouched is a FINDING, not a detail: raise it even though the unedited site never
   appears in the diff. Both gates are diff-scoped and structurally cannot see an edit that
   is absent from a file the diff never touched — the dominant defect class in this
   repository's own audit, ~38 instances in one shard.
   A DATA reference is a call site too: for every field the change adds that holds another
   record's id, enumerate the places that write it, read it and REMOVE it. A deletion path
   that strips one holder and not its siblings leaves a dangling reference — the record
   rendering a pointer to something that no longer exists — and it is invisible to both
   gates for the same diff-scoped reason.
   AN OPERATION HAS AN INVERSE, and the sweep above cannot reach it. For every operation
   this change adds or modifies, enumerate that inverse — set against unset, add against
   remove, append against replace, enable against disable, grant against revoke — then
   name and justify each inverse that is not shipped, exactly as an unguarded call site
   must be. An operation shipped without its inverse, and not justified, is a FINDING.
   The reason the sweep cannot reach this class is mechanical rather than a matter of
   diligence: enumerating the callers of a thing that is written never leads to the
   question of whether it can be unwritten. Measured here, six instances shipped past both
   gates while the call-site obligation was already in force, and the most consequential
   was a safety surface: pre-authorization grants accumulated with no revoke, so turning
   autonomy off left every prior grant intact and turning it back on silently restored
   all of them. It was closed by shipping the inverse — `set-autonomy <id> --revoke` — and
   the evidence is kept rather than deleted, because a practice recorded without what went
   wrong to earn it reads as a preference.
2. **Verify against the commit, not the working tree.** The commit is the unit of verification.
   Reading a file in the working tree is NOT verification. For every task, run
   `git show --stat <that task's sha>` and assert that
   every file the task claims to change appears in THAT commit. A task whose claimed file is
   absent from its commit FAILS, even though the working tree holds the intended edit, the
   suite passes and both gates are green. Audited here: two commits each claimed to remove a
   file's code and neither staged it, because a `git add` with an explicit path list aborted
   on an already-removed path — all four verification layers were reading the working tree,
   so nothing caught it, and it recurred after being written down in a commit message in the
   same epic.
3. **Declare lifecycle bookkeeping.** A task that is bookkeeping about the change's own
   lifecycle rather than its work — above all the task that ARCHIVES THE CHANGE ITSELF, which
   always qualifies — carries the literal marker `<!-- pm:lifecycle -->` ON THE TASK LINE.
   The engine infers this from nothing else: not the wording, not the commands the text
   names, not the position in the file. Mark it at the moment the task source is AUTHORED
   OR AMENDED — a source written before this capability existed gets the marker the first
   time you touch it, or its archive task counts as outstanding work forever.
   The marker is pm's alone and it COLLIDES with an upstream lint: `openspec validate
   --archived` knows nothing about it, counts raw checkboxes, and therefore FAILS every
   correctly archived pm change — reporting `1 incomplete task` against the same file pm
   reports complete with `· N lifecycle`. Its own help text offers it for pre-commit
   linting; do NOT wire it into a pm-managed repo. Nothing clears that failure: ticking the
   archive task would be a false record and dropping the marker would break pm's own archive
   gate. Ignoring a marked line upstream is the clean fix and it is not pm's to make.
4. **Attribute every commit to its epic.** At the moment each commit is made, record it:
   `update-epic <id> --attribute-commit <sha>`. The engine infers attribution from NOTHING —
   not the files a commit touches, not an epic id in a message — so an unrecorded commit is
   a commit the epic's Gate 2 cannot be checked against. The per-task conventional commit of
   an OpenSpec apply loop always qualifies. Work already in flight is covered too: catch up
   in the order the commits landed, then keep attributing forward. Each value is resolved
   when it is written and stored as its full object name — `HEAD` or a tag records the
   commit it names at that moment, and a value that is not a commit in this clone is
   refused with nothing written. The array is append-only — the engine never reorders it and
   records each commit once (a repeat is a no-op) — and every attributed commit must be reached by a recorded Gate 2
   `headSha` (equal to that head or an ancestor of it), whatever position it holds: one the reviewed
   head does not reach reads as a stale verdict and refuses the archive.
   ONE EXCLUSION, and it is not a judgment call: the commit that moves
   the change's directory (`changeRoot` from `openspec status --change <id> --json`) into its archive,
   and any commit that only relocates or deletes a
   change's artifacts rather than implementing its work, is lifecycle bookkeeping and
   MUST NOT be attributed. That move lands after the reviewed range by construction, so
   attributing it
   makes the epic's own Gate 2 stale at the instant the archive gate reads it. The same holds for
   the lifecycle commits a required task makes AFTER Gate 2 is recorded (the lessons item 7 routes,
   the task-list tick): commit them before recording Gate 2 where you can, and do not attribute
   them where you cannot — the engine says so when an attribution turns the verdict stale, and
   `--withdraw-commit` undoes it.
5. **Review a release's specs against each other.** Gate 1 and Gate 2 each take ONE CHANGE
   as their unit, so nothing above them asks whether a release's specs AGREE. Before the
   `openspec-apply-change` skill runs on any release holding two or more spec files — counted FLAT
   across its member changes, so one change carrying six specs qualifies — and again after any round
   of concurrent amendment, dispatch FRESH-CONTEXT reviewers at the release's whole spec
   set (one under `standard`, two with different lenses under `thorough`) and ask the six
   questions: contradiction, double ownership, unmeetable requirements, gaps against the
   proposal's Resolves list, vocabulary forks, and shared chokepoints. Split every finding
   into BLOCKS and POLISH, fix the BLOCKS, decline most POLISH and say why — a review of a
   large document always returns something, so "no findings" is not a stopping condition.
   A contradiction is never POLISH. Then record the verdict:
   `record-cross-spec-review <releaseId> --verdict pass|fail --reviewer "<identity>"`.
   The engine enumerates the spec set from disk and hashes it, so a spec ADDED to the
   release afterwards — or a reviewed spec amended — marks the verdict stale on every
   surface; a set you assert instead would go stale in exactly the way this gate exists to
   catch. Measured here: this pass returned 5 Critical and 10 Important against six specs
   that had each passed `openspec validate --strict` and would each have passed Gate 1
   alone, including a flagship scenario that was unreachable.
6. **End work by recording a disposition.** An epic, a story, a deferral or a release
   exclusion ENDS by recording a terminal disposition carrying its required reason, and
   never by removing the record. The archive verb takes TWO halves in ONE invocation — the
   disposition AND a deferral assertion — because the gate refuses either half alone:
   `update-epic <id> --status archived --outcome delivered|killed|superseded|abandoned|declined|unreconstructable --reason "<why>" --no-deferrals`
   (every outcome except `delivered` requires the reason; for an openspec-lane epic, `delivered` also needs a passing Gate 2,
   and `unconsidered-outcomes` or the archive gate's refusal names the review to record first). `--no-deferrals` is the explicit
   "there are none" and is a claim, not a default — swap it for `--deferral
   "<epicId>:<artifact section>"` where work is now held by a registered epic, or
   `--declined-deferral "<what>:<why not>"` where you are deliberately not doing it; both
   repeat, and the engine will not read your artifacts to guess.
   Deletion removes the record of projected work, which is
   precisely what a disposition exists to preserve. `remove-epic` stays available and
   ungated for what it is for: an epic registered in error, a duplicate, a mistake made a
   minute ago — where there is no disposition to record because there was no work.
7. **Route what the work taught you.** A change teaches three kinds of thing and each has a
   different destination. Route them BEFORE the change closes, while the evidence is still
   recoverable. Nothing above this asks, so silence here reads as "nothing was learned"
   rather than "nobody looked", and the two are indistinguishable afterwards.
   A PRACTICE, GATE OR DISCIPLINE you adopted to get this change done: register it as an
   epic, and file it with the tracker as well when it belongs to a product other people
   use. The evidence goes with it — what went wrong that made the practice necessary,
   with numbers. That evidence is the strongest part of the eventual spec and it is
   unrecoverable later; a practice registered without it reads as a preference.
   FRICTION IN THE TOOLING that you routed around: file it — `/pm-feedback [bug|feature]
   "<summary>"` for pm itself, and wherever it is tracked for anything else. THIS IS THE
   DIRECTION THAT GETS MISSED, and the reason is mechanical: a workaround produces working
   output, so nothing looks broken and nothing prompts. Hand-editing a file a tool owns
   because no verb exists for it, a command the tool EMITTED that did not run as written,
   a convention you invented that the tool should have supplied, anything you did twice by
   hand that it could have done once — each of those is a filing, not a footnote. Measured:
   two sessions hit one broken recipe in an afternoon, each invented a workaround, neither
   reported it until asked.
   A PROCESS FAILURE — how we work, rather than what the tool should do: a lesson file in
   `docs/lessons/`, carrying its `trigger` written as the situation BEFORE the mistake, a
   concrete `cost`, and `enforced_in` naming where its rule actually binds. Give it a
   `detect:` matcher only where the situation is recognisable with near-certainty — the
   `lesson-advice` hook fires on that matcher before the next mistake, and a hook that is
   wrong 7 times in 8 trains everyone to ignore the one time it is right, so a lesson that
   cannot be matched precisely stays retrieval-only.
   Name which of the three it is out loud. A process lesson filed as a feature request
   never gets built, and a product gap written down as a lesson never gets fixed.
8. **Prove every guard can fail.** For each guard this change adds, MUTATE it — remove or invert its
   condition — and run the tests: one must fail. Save and commit the run as
   `mutation-evidence.txt` beside the change or plan. A SURVIVING mutant is a finding to fix,
   not a test to delete. No guard added: say so, and why, instead. Write every RED note
   task-relative ("fails after 2.4"), never a bare "fails today"; re-run it when its own task
   starts. The `mutation-pass` skill carries the method.
9. **Stop and escalate at the second failure.** One retry is iteration; the second failure of the same kind (same test, finding or error, any role,
   `certify` included) is a STOP. Stop same-tier retries, hand the evidence (output, tries, diff)
   to the model the `review` role resolves to (`profile`; default `opus`; the advisor tool if
   present) and ask what is wrong. At or above that tier: ask the user. No switch or autonomy grant
   covers continuing; note a person's go-ahead (`record-decision`, or `update-epic <id> --notes "floor
   override: <what/why/who>"` while tracking is off). A `spend-guard` STOP too: escalate once, to the
   stricter target (the user outranks a model tier). At closeout state each stop that fired, or "none".

## Intake — triage an ask against the whole backlog BEFORE registering it

The ask is the ONLY moment the whole backlog is cheap to consider: afterwards nothing re-reads it
as a set, so an ask that duplicates existing work in another shape becomes a permanent second
epic. The dedup that exists is IDENTITY-based (same id, or the same `externalUrl`) and catches a
re-run of sync and nothing else. (Evidence: the conductor skill, Intake.)

1. **Get the candidate set mechanically.** Before any `add-epic`, run
   `/pm-triage "<the ask, in its own words>"` (`--ask=<ask>` if it starts with `-`). It returns the epics that share
   distinctive vocabulary with the ask (with the shared tokens), the open `releases[]`, the lane
   this repo's routing picks, and the backlog's shape. Its `verdict: null` is not a placeholder: the engine computes
   what is WORTH READING and never decides. A lexical overlap is not a claim that two asks are one.
2. **READ the candidates — do not skim the scores.** Open each one that could plausibly be
   the same work. A high score with unrelated intent is a miss; a low score on an epic whose
   description covers the ask is a hit. That judgment is yours.
3. **Record the relationship you found**, rather than leaving it in the conversation:
   `add-epic … --link "relates-to:<id>:<why>"` where the two asks inform each other;
   `--link "supersedes:<id>:<why>"` where this ask REPLACES an existing epic — then end the
   superseded one with its own disposition (`--outcome superseded --reason "<what replaced
   it>"`): a consolidation that leaves both epics open has consolidated nothing. A candidate
   `triage` marks `superseded: true` is already dead — do not consolidate into it.
4. **Decide the lane; do not inherit it.** `triage` already ran `suggest-lane`; its answer
   reads THE ASK (the words, the size, this repo's `laneRouting` overrides) and nothing else. It
   cannot ask whether this work SERVES something already committed to: pm holds no milestone or product context to weigh beyond the release records `triage` lists. The suggestion is an input;
   the lane is your call. THE TIE-BREAK IS ASYMMETRIC: `claude-code` means no spec,
   no plan, no gate and no stories — right for a sub-2-hour tweak, and a misrouted epic leaves
   no record of what it was FOR. Over-processing costs hours; under-processing costs the record
   permanently. So an unresolved routing question resolves AWAY from `claude-code`, never into it.
   Whenever you register in a lane other than the one routing suggested, say why on the epic:
   `update-epic <id> --notes "lane: <chosen> not <routed> — <why>"`. It binds every path
   that registers an epic, the tracker-sync procedures below included.
5. **Say no out loud when the answer is no.** Declining by never registering destroys the
   record that anybody considered it. Register it, then
   `update-epic <id> --status archived --outcome declined --reason "<why not>" --no-deferrals`.
   Two commands, deliberately: creating an epic directly at `archived` stamps an engine record
   carrying no reason, which is the silence this step removes.

**This is not a substitute for the identity dedup in the sync procedures below, and they are
not a substitute for it.** A URL match answers "have I already mirrored THIS item"; triage
answers "is this ask already in the backlog under another name". Run both.

## Reporting — pm owns what is recorded and what is said; you own how you say it

This section governs how you REPORT. It never governs what the sections above instruct you to
DO: a brevity contract shortens prose, it does not authorise skipping a required task item, a
gate, or a recorded disposition.

1. **A recorded fact is not output, and no contract shortens it.** `--outcome` and its
   `--reason`, `--no-deferrals` or the deferrals it stands in for, a gate verdict or its
   withdrawal (`--withdraw-gate-review`), `--attribute-commit` or `--withdraw-commit`,
   `--notify`, `record-reconcile`, `record-cross-spec-review` — these
   are WRITES to `.conductor/state.json`, not sentences. Applying a communication preference
   to one is data loss, not brevity.
2. **A report another AGENT reads back is a wire format and does not bend.** The
   `hierarchy-child-executor`'s `STATUS/DONE/DECISIONS/CONCERNS` block, the
   `merge-conflict-resolver`'s, and the `reconciler`'s `VERDICT/AMENDMENTS/NOTES`: the
   orchestrator branches on `STATUS`, and `VERDICT`'s value space is enforced by
   `record-reconcile` one hop later. Keep those field names and that order exactly. The PROSE
   INSIDE a field is ordinary writing and follows item 3 like anything else.
3. **Everything a HUMAN reads follows the user's contract, not pm's.** The consolidated
   end-of-hierarchy report, the end-of-epic autonomy report, the preflight question batch, a
   gate summary, `/pm-status` narration, `/pm-next`'s recommendation. If the user
   has an output style, or a communication contract in their CLAUDE.md, render pm's
   human-facing output in THAT shape. pm's headings are a DEFAULT for a user who has
   configured none — not a house style that outranks one. Two competing formats in one
   session is the defect.
4. **Map the content into their shape; never drop it to fit.** Reshaping is always allowed;
   omitting is never. Where the user's shape has no slot for something pm requires — the
   `notifications[]` read-back, the explicit "are you OK with these?" checkpoint, the
   deferral list, a blocked child, a `CONCERNS` line worth flagging — ADD a slot rather than
   drop the element. Silently deleting an obligation to fit a terse contract is the same
   failure as imposing pm's format over theirs, pointed the other way.
5. **CLAUDE.md is the only channel that reaches a subagent.** A subagent inherits every level
   of the CLAUDE.md hierarchy the main conversation loads, `~/.claude/CLAUDE.md` included; an
   OUTPUT STYLE applies to the main conversation ONLY and does not reach one. So when you
   dispatch a `hierarchy-child-executor` or the `reconciler` and the user's contract lives
   only in an output style, carry it into the dispatch prompt yourself — otherwise the child
   cannot honour a preference it was never given.

## Epic-level autonomy

An epic's `autonomy` block (`.conductor/state.json`) can grant it broad execution trust —
`level: "off"` by default (today's behavior, unchanged). Setting `level: "autonomous"`
removes the need to ask before each phase transition, but NEVER removes a genuine safety stop.
This is development-time only — it never covers actions with irreversible EXTERNAL side
effects (sending email/Slack, deploying to production, third-party API calls, pushing to a
shared branch); those are out of scope regardless of autonomy level.

1. **Preflight before flipping the switch** — see the `conductor` skill's
   "Epic-level autonomy — the preflight scan" section for the full process. In short: read
   the epic's full source, produce a short batch of destructive-risk-points +
   genuine-unknowns questions, get the user's answers, THEN record them:
   `set-autonomy <id> --preauthorize "<action>:<reason>"` / `--context "<note>"`, and only
   then `set-autonomy <id> --level autonomous`. For routine, repeated categories of action
   instead of enumerating each one, use the shorthand
   `--preauthorize "category:<filesystem|network|schema|external-api>:<reason>"` — see the
   `conductor` skill's "Epic-level autonomy" section for the exact keyword heuristic each
   category matches at decision-rule time.
2. **Execution-time decision rule** — check every destructive action against these, in
   order, before treating it as a stop:
   a. Already pre-authorized in the preflight — either an exact `action` match or the
      action falls under a granted `category` (per the category heuristic)? → proceed,
      record via `--notify`. A REVOKED grant covers NOTHING, and neither does a grant that
      names nothing — an empty action or category, which a state file written before the
      revoke shipped can still hold and which no `--revoke` can name. Both authorise nothing
      whatever the level says, and `set-autonomy <id> --level autonomous` prints the live
      grants it is arming so you can read what is actually in force.
   b. No backup/restore path exists? → STOP regardless of autonomy level.
   c. Destructive but restorable (backed up first)? → WARN — `--notify` it immediately, proceed.
   d. No context to act on? → STOP — a real gap, not a false stall.
   e. Consequential and not yet notified? → `--notify` it immediately, then proceed.
3. **Notify incrementally, not at the end** — `--notify` writes durably to `state.json`'s
   `notifications[]` the moment a WARN-class (c) or consequential (e) decision is made. Do this
   AS EACH DECISION HAPPENS, not batched — a session can be compacted or interrupted mid-epic,
   and anything not yet `--notify`'d is lost when that happens.
4. **End-of-epic report** — on completion, read back the accumulated `notifications[]` and
   report what was asked, what was done, and the decisions made in the user's absence (drawn
   from that log, not from memory), with an explicit "are you OK with these?" checkpoint, THEN
   run tests. Leave room to iterate — including rewriting code — if the user is not satisfied.

## Execution profile

How intensely to review, which model and effort each job role runs on, and how often you report.
Each field resolves independently, most specific first: the epic's own value, else its lane's,
else the project's, else the built-in default (review `standard`, verbosity `quiet`, and per model role: plan opus (high), implement sonnet (medium), test sonnet (low), review opus (high), mechanical sonnet (low), rudimentary haiku).
Set the project or a lane with `set-profile` (every set has an `--unset`); an epic sets its own
through `add-epic`, `add-many` or `update-epic`; `profile` prints the effective values with the layer each came from
(pass its `--epic` flag for one epic). The engine records and emits the profile — it never
dispatches an agent or checks which model ran.

Project values:
- review: standard (project)
- verbosity: quiet (default)
- model plan: opus (high) (default)
- model implement: sonnet (medium) (default)
- model test: sonnet (low) (default)
- model review: opus (high) (default)
- model mechanical: sonnet (low) (default)
- model rudimentary: haiku (default)

Lane overrides: none.

**Before dispatching a job** (plan, implement, test, review, mechanical, rudimentary), resolve the active epic's
profile and run that job's role on its `{model, effort}` where your platform lets you set them
per dispatch. Where it does not, say so rather than implying it was applied.

**One-shot build.** To have a top-tier model build an epic straight off its finished plan, set
`--model implement=fable:<effort>` on that epic: an override of `implement`, not a separate role.

**Verbosity:** `quiet` — one completion message per epic; `verbose` — a message at each phase
transition and gate.

**Review mode.** Review intensity is a bounded dial, not a free-form call each time — set via
`set-review-mode --mode <off|standard|thorough>` (default: `standard` if never set).

| Mode | Reviewer budget | Trigger |
|------|-----------------|---------|
| `off` | none — self-review only | tiny, low-risk, single-file claude-code tweaks |
| `standard` | one fresh-context reviewer per gate | the default: OpenSpec Gate 1/Gate 2, a Superpowers task review |
| `thorough` | two independent fresh-context reviewers per gate; adjudicate any disagreement yourself | schema/migration changes, security-sensitive work, or anything explicitly flagged high-stakes |

Current mode: **standard**.

## Release candidate

Building a release from several changes? Do not run a Gate 2 round per change: batch the work by
area, merge every worktree branch into ONE candidate branch (`rc/<releaseId>`), review that
candidate ONCE, and push once. The `release-candidate` skill carries the procedure — load it
before you start. Two rules to get right without it:

- **The budget is the highest review among the candidate members.** The converged review runs at
  the highest effective `review` of the members not yet archived that have built work in the
  range (`thorough` two independent reviewers, `standard` one, `off` your own self-review), so one
  `thorough` member makes the whole candidate `thorough`.
- **One round; only a Critical reopens it.** An Important finding is fixed and re-tested, not
  re-reviewed; a Minor one is logged and never re-reviewed.

Recording: attribute each fix commit to the member whose code it fixes, then record the verdict
with `record-gate-review` as Gate 2 for EACH candidate member at the SAME base and head, after
the last fix has merged. A verdict recorded before a fix is stale. `release show` reads whether the
members converged.

## Feedback — don't let friction stay silent

If you hit a bug, a missing CLI verb, an unexpected limitation, or repeated friction
working with this plugin — in this repo or any repo using it — don't just work around it
and move on. File it: `/pm-feedback [bug|feature] "<summary>"` against `cfdude/pm`, or ask
the user "want me to file this as feedback?" if you're not sure it's worth it. The failure
mode this guards against is silent: hand-editing `.conductor/state.json` to flip a story's
`done` flag (no CLI verb exists for it) recurred across several separate sessions before
anyone reported it, even though `/pm-feedback` existed the whole time. A filed issue is
cheap; an unreported recurring papercut is not — silent pain is where a product fails its
users.

## GitHub issue sync (o/n)

This tracker is inward: open items in github-issues become conductor epics, same pattern as the
OpenSpec/Superpowers auto-registration `sync` already does for on-disk changes/plans. The
pm plugin NEVER calls github-issues itself — as part of running `/pm-sync`, YOU (the interactive
agent) do:
1. `gh issue list --repo o/n --state open --limit 1000 --json number,title,url,updatedAt,labels`.
   Preflight, BEFORE running that line: this step needs the `gh` CLI **and** an authenticated GitHub account — `command -v gh` and `gh auth status`. If either is missing, say so, name what to install or authenticate, and STOP this section; an inward sync is a READ and has no credential-free substitute, so reporting a clean sync you could not perform is worse than reporting that you could not perform it.
   If it returns 1000 items the list may be truncated: raise `--limit` and list again, and
   do not run the closed-item step on a list that reached its bound — an item missing from a
   truncated list is not an item that closed.
2. For each item, check `.conductor/state.json` for an epic whose `externalUrl` matches that
   item's URL — if so, skip it (already mirrored; re-running sync must never create a duplicate
   epic for the same item). Match on `externalUrl` when both sides carry one, never on a bare
   `externalId`: item numbers are unique only within one tracker/repo, so two trackers can each
   hold an item numbered the same without those being the same item. Where one side has no URL,
   they are not a duplicate either — a URL-less legacy epic must not block a genuinely distinct item.
   An ARCHIVED epic still holds its item's URL — the engine refuses a second epic for it and names
   the holder. When an item comes back REOPENED, never register a second epic for it: propose
   `update-epic <id> --status untriaged` on the archived holder to the user instead.
3. Otherwise register a new untriaged epic, running this line as written with only its
   placeholders filled in. Fill every placeholder taken from the item — `<issue-title>`, `<issue-url>` — as
   ONE shell-quoted word: wrap the value in single quotes and write each `'` inside it as `'\''`.
   Never use double quotes: `$(…)`, backticks and `"` inside them change the command. Keep
   `--title=` and `--ask=` attached to their values: that is what lets a title that starts with
   `-` reach the engine as a title.
   `add-epic --id gh-o-n-<issue-number> --title=<issue-title> --status untriaged --external-id <issue-number> --external-url=<issue-url> --external-updated-at <issue-updated-at> --lane <lane> --priority P2 --summary=<one-line summary>`
   Write `<one-line summary>` from the item's body: one line, at most 200 characters, in your own
   words and never the raw body, as ONE single-quoted word like the other placeholders. When the
   body gives nothing to summarise, leave `--summary=` off rather than invent one.
   Take `<lane>` from LANE ROUTING, never a fixed value: run `suggest-lane --ask=<issue-title>`
   and use the lane it returns; when it returns none, apply this repo's generic lane
   heuristic. The lane decides whether the work leaves any spec, plan or gate record, so
   a hardcoded one decides that silently for every mirrored item. If the routed lane is
   wrong for a particular item, register it in the lane you judge correct and record the
   reason on the epic: `update-epic <id> --notes "lane: <chosen> not <routed> — <why>"`.
   The id is DERIVED, never invented: `gh-o-n-<issue-number>` — this tracker's system and scope,
   then the item's own key. The same item therefore yields the same epic id in every repo and
   every session, so a second registration of it is refused as a duplicate instead of landing as
   a second epic under a different invented slug, and the same key in two different trackers
   derives two DISTINCT ids. Use a `P0`/`P1`/`P2`/`P3` label's priority when the item carries
   one, `P2` otherwise.
4. Set `--title` from the item title so the epic is legible before you triage it further.
5. For every epic ALREADY linked to an item here, compare that item's tracker-side
   updated timestamp against the epic's `externalUpdatedAt` watermark, and READ the ones
   whose timestamp is newer. Record what you read with `update-epic <id>
   --external-updated-at <iso>` (or `record-tracker-refresh` when you owe a verdict) —
   seeing an item in the list response is not reading it, so listing alone must never
   advance the watermark or sync erases the drift it exists to find.
6. For every epic linked to an item HERE that did NOT appear in the open list you just
   read, that item is no longer open — the reciprocal of step 2, and the half that ends an
   epic rather than creating one. Absence from an open-item list is not proof on its own (an
   item can be deleted, transferred or moved out of this scope), so READ THE ITEM first.
   Then, where the epic's status is not already `archived`, PROPOSE its disposition to the
   user and let them confirm it — never write one unasked:
   `update-epic <id> --status archived --outcome delivered|killed|superseded|abandoned|declined|unreconstructable --reason "<why>" --no-deferrals`.
   WHICH outcome it is, and the reason that goes with it, is a judgment about what happened
   to the work; github-issues closing an item does not say which one and pm will not guess. An epic
   that is already `archived` owes nothing here — it ended, and a record that ended does not
   need a second ending. Then re-render with `/pm-status`.
   For an openspec-lane epic, `delivered` also needs a passing Gate 2 — the archive gate refuses
   it otherwise, and `unconsidered-outcomes` or that refusal names the review to record first.

## Secondary tracker sync (github-issues · o/s)

This is a SECONDARY tracker — inward pull + completion writeback only. YOU (the interactive
agent) own this sync — the pm plugin NEVER calls github-issues itself. A secondary tracker
NEVER gets outward-created issues: a new local epic, or an epic's status change, never
causes you to create or transition an issue here — that stays exclusive to the primary
tracker above (if configured).

**Inward pull** — as part of running `/pm-sync`:
1. `gh issue list --repo o/s --state open --limit 1000 --json number,title,url,updatedAt,labels`.
   Preflight, BEFORE running that line: this step needs the `gh` CLI **and** an authenticated GitHub account — `command -v gh` and `gh auth status`. If either is missing, say so, name what to install or authenticate, and STOP this section; an inward sync is a READ and has no credential-free substitute, so reporting a clean sync you could not perform is worse than reporting that you could not perform it.
   If it returns 1000 items the list may be truncated: raise `--limit` and list again, and
   do not run the closed-item step on a list that reached its bound — an item missing from a
   truncated list is not an item that closed.
2. For each item, check `.conductor/state.json` for an epic whose `externalUrl` matches that
   item's URL — if so, skip it (already mirrored; re-running sync must never create a duplicate
   epic for the same item). Match on `externalUrl` when both sides carry one, never on a bare
   `externalId`: item numbers are unique only within one tracker/repo, so two trackers can each
   hold an item numbered the same without those being the same item. Where one side has no URL,
   they are not a duplicate either — a URL-less legacy epic must not block a genuinely distinct item.
   An ARCHIVED epic still holds its item's URL — the engine refuses a second epic for it and names
   the holder. When an item comes back REOPENED, never register a second epic for it: propose
   `update-epic <id> --status untriaged` on the archived holder to the user instead.
3. Otherwise register a new untriaged epic, running this line as written with only its
   placeholders filled in. Fill every placeholder taken from the item — `<issue-title>`, `<issue-url>` — as
   ONE shell-quoted word: wrap the value in single quotes and write each `'` inside it as `'\''`.
   Never use double quotes: `$(…)`, backticks and `"` inside them change the command. Keep
   `--title=` and `--ask=` attached to their values: that is what lets a title that starts with
   `-` reach the engine as a title.
   `add-epic --id gh-o-s-<issue-number> --title=<issue-title> --status untriaged --external-id <issue-number> --external-url=<issue-url> --external-updated-at <issue-updated-at> --lane <lane> --priority P2 --summary=<one-line summary>`
   Write `<one-line summary>` from the item's body: one line, at most 200 characters, in your own
   words and never the raw body, as ONE single-quoted word like the other placeholders. When the
   body gives nothing to summarise, leave `--summary=` off rather than invent one.
   Take `<lane>` from LANE ROUTING, never a fixed value: run `suggest-lane --ask=<issue-title>`
   and use the lane it returns; when it returns none, apply this repo's generic lane
   heuristic. The lane decides whether the work leaves any spec, plan or gate record, so
   a hardcoded one decides that silently for every mirrored item. If the routed lane is
   wrong for a particular item, register it in the lane you judge correct and record the
   reason on the epic: `update-epic <id> --notes "lane: <chosen> not <routed> — <why>"`.
   The id is DERIVED, never invented: `gh-o-s-<issue-number>` — this tracker's system and scope,
   then the item's own key. The same item therefore yields the same epic id in every repo and
   every session, so a second registration of it is refused as a duplicate instead of landing as
   a second epic under a different invented slug, and the same key in two different trackers
   derives two DISTINCT ids. Use a `P0`/`P1`/`P2`/`P3` label's priority when the item carries
   one, `P2` otherwise.
4. For every epic ALREADY linked to an item here, compare that item's tracker-side
   updated timestamp against the epic's `externalUpdatedAt` watermark, and READ the ones
   whose timestamp is newer. Record what you read with `update-epic <id>
   --external-updated-at <iso>` (or `record-tracker-refresh` when you owe a verdict) —
   seeing an item in the list response is not reading it, so listing alone must never
   advance the watermark or sync erases the drift it exists to find.
5. For every epic linked to an item HERE that did NOT appear in the open list you just
   read, that item is no longer open — the reciprocal of step 2, and the half that ends an
   epic rather than creating one. Absence from an open-item list is not proof on its own (an
   item can be deleted, transferred or moved out of this scope), so READ THE ITEM first.
   Then, where the epic's status is not already `archived`, PROPOSE its disposition to the
   user and let them confirm it — never write one unasked:
   `update-epic <id> --status archived --outcome delivered|killed|superseded|abandoned|declined|unreconstructable --reason "<why>" --no-deferrals`.
   WHICH outcome it is, and the reason that goes with it, is a judgment about what happened
   to the work; github-issues closing an item does not say which one and pm will not guess. An epic
   that is already `archived` owes nothing here — it ended, and a record that ended does not
   need a second ending. Then re-render with `/pm-status`.
   For an openspec-lane epic, `delivered` also needs a passing Gate 2 — the archive gate refuses
   it otherwise, and `unconsidered-outcomes` or that refusal names the review to record first.

**Completion status writeback** — when an epic whose `externalUrl` matches this secondary
tracker's repo (`o/s`) transitions to
`status: "archived"`, close/transition the linked issue here too, using your own
tooling — check its current state first so a re-run does not error on an already-closed
issue.

## Sync after completing tracker-linked work

After you close/transition a tracker-linked issue as part of completing an epic (the
writeback steps above), immediately re-sync with your tracker(s) — run `/pm-sync` — to pull
in anything new that appeared while you were heads-down. You're already doing tracker I/O
for this epic, so this is the cheapest moment to catch it; this applies whether you have one
tracker or several (primary + secondary) configured.

## Boards

The `project-boards` skill and `/pm-boards` draw the backlog and release boards from `board --json`. Refresh them after
`/pm-sync`, a status change, a release or mission write, or a gate record. `set-boards off` turns them off.

## Re-read the source before an epic becomes the work

An epic becoming active is the moment specs or a plan get drawn for it. Before that, re-read
what it is FOR. Which source depends on provenance, never on any tracker's direction:
- The epic has an `externalId` → re-read the LINKED ITEM (body, comments, labels, state), then
  record what you found: `record-tracker-refresh <id> --verdict unchanged|material-change
  --external-updated-at <iso> [--summary "<what changed>"]`. The timestamp is the tracker's
  own, never a local clock reading, and recording it clears the obligation.
- The epic has NO `externalId` → re-read its local source: its plan document, or its OpenSpec
  proposal plus its tasks. This one is instruction only — nothing is recorded in state for it,
  and `record-tracker-refresh` refuses such an epic by name rather than accepting a verdict
  about a linked item that does not exist.
An outward-mirrored epic owes the same look as an inward-born one: a linked item accumulates
third-party context regardless of which way it was born. Origin decides only whose ask wins
when the item and a local spec disagree.
An OpenSpec-lane epic owes one more check before it is treated as ready to apply: confirm its
planning is COMPLETE — every artifact your OpenSpec schema requires exists and they agree with one
another. If any is missing, or one contradicts another, finish the planning first; never start
building against a partial plan. This is an obligation and not a command: pm names no OpenSpec
invocation for it, because how to check belongs to the OpenSpec you have installed.
<!-- END pm-conductor rules -->
