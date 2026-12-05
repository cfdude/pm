// scripts/lib/verb-effects.mjs
// WHICH SUBCOMMANDS TOUCH THE WORKING TREE. One declaration, checked two ways.
//
// #85: there was no stated contract for this, and it matters the moment anything inspects a
// conductor it does not own. An orchestrator wanting a guaranteed read of a sibling repo's
// backlog reached for `render` — the natural-sounding "show me the current state" verb — and
// silently dirtied that repo, producing drift it then went to reconcile.
//
// A doc alone would not have survived: the risk is someone adding a write to a verb that used to
// be safe, and prose cannot notice that. So scripts/test/conductor-25.test.mjs checks this table
// BOTH ways —
//   * COMPLETENESS against conductor.mjs's own dispatch object, read from source, so a verb added
//     later without an entry here fails rather than defaulting to an unstated claim;
//   * BEHAVIOUR for every `read-only` entry carrying an `exercise` argument list: the whole repo
//     is hashed by content AND mtime before and after, so a rewrite with identical bytes counts
//     as a write.
//
// A `--read-only` enforcement flag was considered and DECLINED. It would have to be threaded
// through or sniffed from argv at fifty verbs, and it answers the question at call time for a
// caller who already has to trust the flag was wired up; the CI-time behavioural check answers
// #85's actual need — "a flag survives someone adding a write to a verb that used to be safe" —
// without shipping anything.
//
// THREE readings, and the third is not a hedge:
//   effect: "read-only"  + exercise: [...]  — VERIFIED. The suite runs it and asserts nothing moved.
//   effect: "read-only"  + no exercise      — DECLARED but not exercised here (needs a fixture
//                                             this check does not build). Silence and "verified"
//                                             must not look the same.
//   effect: "mutates"    + writes: "…"      — DECLARED mutating, naming what it touches.
//
// `epicWriting: true` marks the NON-hook verbs whose save can change an epic's record. It is the one list
// `--session` is declared from (constants.mjs derives the flag's `commands` from it), so a verb added with the
// marker accepts the flag with no second edit; a test holds it equal to every verb whose `writes` names an epic.
//
// `hook: true` marks the verbs pm's own hooks/hooks.json invokes (verb-surface.test.mjs asserts the
// marked set equals that file's verbs). It is what the pre-dispatch command-line check reads to keep
// a hook verb DORMANT in a repository without pm: a hook line the engine would refuse must not print
// an error into every project on the machine. Select hook verbs by this marker, never by a list.
//
// MEASURED, 2026-08-29 on 0.32.0, and it corrects #85's own premise: `render` no longer dirties
// the tree on EVERY call. #81's fix made both of its writes content-conditional — PROJECT.md is
// skipped when only the "Last rendered" line differs, and the render stamp is skipped when
// state.json's mtime has not moved. It is still `mutates`: with anything to render it rewrites
// PROJECT.md and .conductor/render-stamp.json, which is exactly what a caller inspecting someone
// else's repo must not trigger. Idempotent-when-nothing-changed is not read-only.

import { repoRel } from "./pm-paths.mjs";

export const VERB_EFFECTS = {
  // ─────────────── read-only: safe to run against a repo you do not own ───────────────
  brief: { effect: "read-only", hook: true, exercise: [], note: "prints the SessionStart additionalContext JSON" },
  changelog: { effect: "read-only", exercise: [], note: "prints the changelog delta between the stamped and installed versions" },
  changesets: { effect: "read-only", exercise: [], note: "lists pending .changesets/*.md fragments" },
  "gate-guard": { effect: "read-only", hook: true, exercise: [], note: "PreToolUse decision; reads state and the hook payload on stdin" },
  integrity: { effect: "read-only", exercise: [], note: "audits the record for shapes that cannot be true; reports, never repairs" },
  "lesson-advice": { effect: "read-only", hook: true, exercise: [], note: "PreToolUse advisory; reads docs/lessons/ frontmatter and the hook payload on stdin, writes nothing and never blocks" },
  "plan-hierarchy": { effect: "read-only", exercise: ["--parent", "p"], note: "recomputes execution batches fresh every call; no persistent state" },
  rules: { effect: "read-only", exercise: [], note: "prints the CLAUDE.md rules block to stdout — `write-rules` is the writing half" },
  "rules-target": { effect: "read-only", exercise: [], note: "prints which file this platform's rules block belongs in; deliberately does NOT record the platform" },
  profile: { effect: "read-only", exercise: [], note: "prints the effective execution profile with each value's source layer; writes nothing" },
  "suggest-lane": { effect: "read-only", exercise: ["a caching bug"], note: "returns the routed lane for a title" },
  triage: { effect: "read-only", exercise: ["a caching bug in the renderer"], note: "candidate duplicates + lane suggestion; emits verdict:null and registers nothing" },
  "verify-specs": { effect: "read-only", exercise: [], note: "design-document coverage inventory" },
  overhead: { effect: "read-only", exercise: [], note: "reports what pm injects into a session, by surface and feature, in memory; opens no spend or transcript path" },
  list: { effect: "read-only", exercise: [], note: "lists the record's epics, filtered by --status/--lane/--linked-to; the engine's answer where agents used to read state.json" },
  // #84's whole point: an orchestrator asks "is it safe to write here" BEFORE dispatching into
  // a sibling repo. A verb that dirtied that repo to answer would be answering its own question
  // wrongly — so this one is exercised, not merely declared.
  owners: { effect: "read-only", exercise: [], note: "advisory claim report — who holds what, and how stale" },
  // project-boards. The snapshot the boards read: epics, releases, mission and the derived values, computed once. It runs
  // no git and no network, and it is exercised, so a write added to it later fails the suite rather than a page.
  board: { effect: "read-only", exercise: ["--json"], note: "prints the versioned board snapshot (counts, mission, releases, epics, rejected); writes nothing, runs no git, opens no connection" },
  // #111's reader. Read-only in the strict sense the suite checks: it opens `.conductor/activity/`
  // and nothing else, and it does NOT create that directory when it is absent — a reader that
  // scaffolded its own store would dirty a repo merely by being asked a question about it.
  activity: { effect: "read-only", exercise: [], note: "reads the activity log and answers the questions it exists for" },
  // The ONE exercised verb that is SUPPOSED to exit non-zero — its whole job is to fail on
  // drift, and the behavioural check runs it against a repo with a render pending. Declared
  // rather than special-cased in the test, so "this verb fails by design" and "this verb
  // crashed before it ran" stay distinguishable: a crash writes nothing either, and a check
  // that accepted any non-zero exit would prove nothing for the other twelve.
  "verify-state": { effect: "read-only", exercise: [], expectsFailure: true, note: "compares state.json's revision and mtime against the render stamp; exits non-zero on drift and writes nothing" },
  "verify-worktrees": { effect: "read-only", exercise: [], note: "reports stale git worktrees" },
  // 0.40.0's ASK-THE-ENGINE surface for the unconsidered-outcome walker. Read-only in the strict
  // sense this table's behavioural check enforces: it loads state and prints, exactly as `triage`
  // does. It answers a question about a repository's ARCHIVE, which is precisely the question an
  // orchestrator would want to ask of a repo it does not own — so a verb that dirtied that repo
  // to answer it would be the #85 defect again.
  "unconsidered-outcomes": { effect: "read-only", exercise: [], note: "the archived epics whose outcome nobody considered, each with the invocation that would record one" },

  // ─────────────── mutates: never call these against a repo you are only inspecting ───────────────
  init: { effect: "mutates", epicWriting: true, writes: repoRel("state.json") + ", .gitignore, CLAUDE.md, PROJECT.md" },
  render: { effect: "mutates", writes: "PROJECT.md, " + repoRel("render-stamp.json") + " (both skipped when the content would be identical)" },
  snapshot: { effect: "mutates", hook: true, writes: repoRel("brief.txt") + ", plus render()'s writes" },
  // gh#175 `detachedNoOp`: this verb's ENTIRE write set is session bookkeeping, so in a detached
  // tree it writes nothing at all and returns early. Declared HERE rather than as a list of verb
  // names elsewhere, because this table is already the one the warning's gate reads and
  // conductor-25 already asserts it covers every dispatched verb. Two consequences: warning about
  // a discarded write would be false, and commit-nudge is PostToolUse-wired so it would have
  // warned on EVERY Bash tool call in a deployed checkout — three stderr lines and a `git
  // describe` spawn per call, for a verb that does nothing.
  "commit-nudge": { effect: "mutates", hook: true, detachedNoOp: true, writes: repoRel("commit-observe.json") + " (reflog anchor + reported set, under its .lock), " + repoRel("detours.log") + ", state.json's archived-epic self-heal, plus render()'s writes" },
  // `dryRunFlag`: with that flag present the verb writes NOTHING, so the detached-tree "discarded write" warning (conductor.mjs) is false and is not printed.
  sync: { effect: "mutates", epicWriting: true, dryRunFlag: "--dry-run", writes: "state.json — registers newly-found openspec changes and plans as untriaged epics (`--dry-run` writes nothing)" },
  "log-detour": { effect: "mutates", writes: repoRel("detours.log") + " (append-only)" },
  "retract-detour": { effect: "mutates", writes: repoRel("detours.log") + " (append-only), PROJECT.md" },
  // #151. The substantial-detour PUSH and POP were a documented HAND-EDIT of state.json until
  // these existed, so they are `mutates` in the strongest sense: they are the transition, not a
  // record of one. Both go through saveState()'s normal path, so they inherit the write-conflict
  // guard and 0.32.0's read-back verification the hand-edit never had.
  "push-detour": { effect: "mutates", epicWriting: true, writes: "state.json (the paused epic's status, the detour-stack frame, both protocol links and the active pointer), " + repoRel("honcho-memories.log") + ", plus render()'s writes" },
  "drop-detour": { effect: "mutates", epicWriting: true, writes: "state.json (the named epic's detour-stack frame, the may-invalidate link's arming record and drop stamp, and reconcileNeeded), plus render()'s writes — never the epic's status and never the active pointer" },
  "pop-detour": { effect: "mutates", epicWriting: true, writes: "state.json (the popped frame, the resumed epic's status and reconcileNeeded, and the active pointer), " + repoRel("honcho-memories.log") + ", plus render()'s writes" },
  "honcho-memory": { effect: "mutates", writes: repoRel("honcho-memories.log") + " (append-only)" },
  "add-epic": { effect: "mutates", epicWriting: true, writes: "state.json, plus render()'s writes" },
  "add-many": { effect: "mutates", epicWriting: true, writes: "state.json, plus render()'s writes" },
  "update-epic": { effect: "mutates", epicWriting: true, writes: "state.json, plus render()'s writes" },
  "remove-epic": { effect: "mutates", epicWriting: true, writes: "state.json, plus render()'s writes" },
  reorder: { effect: "mutates", epicWriting: true, writes: "state.json (epic rank), plus render()'s writes" },
  "set-active": { effect: "mutates", epicWriting: true, writes: "state.json (the active pointer), plus render()'s writes" },
  "clear-active": { effect: "mutates", epicWriting: true, writes: "state.json (the active pointer), plus render()'s writes" },
  "set-tracker": { effect: "mutates", writes: "state.json (tracker config), CLAUDE.md (the rules block)" },
  // project-boards. `mission show` is a pure read under this verb, like `release show`; the classification is the verb's.
  initiative: { effect: "mutates", writes: "state.json (initiatives: the record, its initiative milestones and non-goals, and its ending history), CLAUDE.md (the `## Initiatives` rules-block section, only when its text changed), plus render()'s writes — except initiative show, which writes nothing at all" },
  mission: { effect: "mutates", writes: "state.json (the mission, its history, the mission milestone and the exit criteria), CLAUDE.md (the `## Mission` rules-block section, only when its text changed), plus render()'s writes — except `mission show`, which writes nothing at all" },
  "set-lane-routing": { effect: "mutates", writes: "state.json (lane-routing overrides)" },
  "set-autonomy": { effect: "mutates", epicWriting: true, writes: "state.json (an epic's autonomy block and notifications)" },
  "set-review-mode": { effect: "mutates", writes: "state.json (the review-mode dial), CLAUDE.md (the rules block)" },
  "set-profile": { effect: "mutates", writes: "state.json (the project or lane execution-profile layer), CLAUDE.md (the rules block), plus render()'s writes" },
  "set-gate-guard": { effect: "mutates", writes: "state.json (the gate-guard toggle)" },
  // `release show [<id>]` is a PURE READ under this verb and writes nothing — the same shape
  // `set-gate-guard`'s read form has. The classification stays `mutates` because it is a property
  // of the VERB, which is what the divergence warning is gated on; declaring it read-only would
  // silence that warning for every real write the verb makes.
  release: { effect: "mutates", epicWriting: true, writes: "state.json (releases, one-way membership, deferrals and the amendments trail; `release here` writes state.releasePlan), plus render()'s writes — except `release show`, which writes nothing at all" },
  "record-reconcile": { effect: "mutates", epicWriting: true, writes: "state.json (the reconcile verdict on an epic's detour link)" },
  "record-gate-review": { effect: "mutates", epicWriting: true, writes: "state.json (gateReview.gateN and, in the same write, the epic's gateRounds tally); a verdict that leaves the recorded rounds signal tripped also prints the STOP block on stderr" },
  "record-cross-spec-review": { effect: "mutates", writes: "state.json (the release-scope verdict and its spec-set hash)" },
  "record-tracker-refresh": { effect: "mutates", epicWriting: true, writes: "state.json (the externalUpdatedAt watermark and refresh verdict)" },
  "set-activity-log": { effect: "mutates", writes: "state.json (the activityLog toggle)" },
  "dev-log": { effect: "mutates", detachedNoOp: true, writes: repoRel("spend/") + " in the MAIN working tree: the ingest `spend` runs (rows, cursor, markers, devlog.jsonl, ingest lock; --no-ingest skips it); --clear removes devlog.jsonl only — never state.json and never a transcript" },
  // project-boards. The default-on boards switch: `off` records the setting, `on` removes it. It rewrites the managed block itself.
  "set-boards": { effect: "mutates", writes: "state.json (the boards switch), CLAUDE.md (the `## Boards` rules-block section), plus render()'s writes (PROJECT.md embeds the brief)" },
  // project-boards 8.3. The project name and key: state.json only (neither value is in the rules block or PROJECT.md).
  "set-project": { effect: "mutates", writes: "state.json (the project name and key); nothing else — no rules block, no render" },
  "set-dev-log": { effect: "mutates", writes: "state.json (the devLog switch); nothing else — it writes no rules block and no ledger file" },
  "set-spend-tracking": { effect: "mutates", writes: "state.json (the spendTracking switch), CLAUDE.md (the rules block), and the main working tree's " + repoRel("spend/timeline.jsonl") },
  // `detachedNoOp`: `spend` writes ONLY into the MAIN working tree's git-ignored .conductor/spend/ and
  // never state.json, and it asks about the main tree's HEAD itself (suppressing its ingest and saying
  // so). The generic "discarded write" warning is about THIS root's tracked record, which `spend`
  // never touches, so printing it from a detached linked worktree would be false.
  spend: { effect: "mutates", detachedNoOp: true, writes: repoRel("spend/") + " in the MAIN working tree (rows, cursor, markers, ingest lock; with --clear/--rebuild also removes or rewrites them, with --clear --timeline the timeline) — never state.json and never a transcript" },
  // token-spend-analysis-and-recommendations: read-only analysis. `mutates` + `detachedNoOp` for `spend-guard`'s reason: with
  // tracking on it runs the same ingest into the MAIN working tree's ignored .conductor/spend/, never state.json.
  "spend-analysis": { effect: "mutates", detachedNoOp: true, writes: repoRel("spend/") + " in the MAIN working tree, only while tracking is on (the same ingest `spend` runs; --no-ingest skips it) — never state.json and never a transcript" },
  // decision-cost-log. `record-decision` writes an epic's decisions (append, or the withdrawal mark) and nothing else; its
  // cost is never stored. `decisions` reads them back: with tracking on it runs the same ingest `spend` runs (the reason
  // `spend-analysis` is `mutates` + `detachedNoOp`), with tracking off it reads state only.
  "record-decision": { effect: "mutates", epicWriting: true, writes: "state.json (an epic's decisions: one appended, or one marked withdrawn and kept), plus render()'s writes" },
  decisions: { effect: "mutates", detachedNoOp: true, writes: repoRel("spend/") + " in the MAIN working tree, only while tracking is on and a live decision exists (the same ingest `spend` runs; --no-ingest skips it) — never state.json and never a transcript" },
  // spend-budget-and-stuck-loop-guard. The limit cascade and the overrides are `state.json` writes; the managed
  // rules block is refreshed only when "a limit is configured" flips.
  "set-spend-guard": { effect: "mutates", epicWriting: true, writes: "state.json (the project, lane or epic spend-guard layer), CLAUDE.md (the rules block, only when a limit first appears or the last goes), plus render()'s writes" },
  "override-spend-guard": { effect: "mutates", epicWriting: true, writes: "state.json (an epic's spendGuardOverrides: appended, or the latest marked revoked and kept), plus render()'s writes; an append (not a revoke) first runs the same ingest spend-guard does, into the MAIN working tree's ignored " + repoRel("spend/") + ", while tracking is on" },
  // `detachedNoOp` for `spend`'s reason: with tracking on `spend-guard` ingests into the MAIN working tree's
  // ignored .conductor/spend/ and never writes state.json (spec: "It writes nothing to state.json"); with
  // tracking off it reads state only. Declared `mutates` for the ingest, not read-only.
  "spend-guard": { effect: "mutates", detachedNoOp: true, writes: repoRel("spend/") + " in the MAIN working tree, only while tracking is on (the same ingest `spend` runs; --no-ingest skips it) — never state.json and never a transcript" },
  // DESTRUCTIVE by nature, which is why it removes nothing without both a selector and --yes.
  "purge-logs": { effect: "mutates", writes: "removes " + repoRel() + " log files — activity segments, write-conflicts.log(.prev), detours.log" },
  claim: { effect: "mutates", epicWriting: true, writes: "state.json (an epic's advisory claim) — or " + repoRel("session-claim.json") + " with --repo" },
  unclaim: { effect: "mutates", epicWriting: true, writes: "state.json (clears an epic's advisory claim) — or removes " + repoRel("session-claim.json") + " with --repo" },
  // The 0.40.0 recovery, available as a verb precisely because it must be RE-RUNNABLE: a
  // checkout that fetches more history recovers dates the earlier run could not see.
  "recover-created-at": { effect: "mutates", epicWriting: true, writes: "state.json (registration dates recovered from local git history), PROJECT.md and " + repoRel("render-stamp.json") + " (via render())" },
  upgrade: { effect: "mutates", epicWriting: true, writes: "state.json (migrations, pmVersion), the platform rules file (the rules block), PROJECT.md and " + repoRel("render-stamp.json") + " (via render()), .gitignore" },
  "write-rules": { effect: "mutates", writes: "CLAUDE.md (or the platform's rules file), state.json (the recorded platform)" },
};
