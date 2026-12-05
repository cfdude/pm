// scripts/lib/constants.mjs
// Shared path/enum constants for the conductor engine. No dependencies on any other
// lib module — every other module may import from here. THREE exceptions, each of which import
// nothing that could cycle back here: `verb-effects.mjs` (the `--force` row below derives the
// verbs it is accepted on from VERB_EFFECTS rather than restating them), `invocation.mjs`
// (the per-call root the path functions below default to) and `pm-paths.mjs` (a leaf: the one module
// that spells the record directory's name, which the six record-path wrappers below delegate to).

import fs from "node:fs";
import path from "node:path";
import { currentCwd, currentEnv, errStream, gitOps, invocation } from "./invocation.mjs";
import { VERB_EFFECTS } from "./verb-effects.mjs";
import { hasRecordDir, recordDir, recordFile } from "./pm-paths.mjs";

// ── the invocation's paths, as FUNCTIONS OF A CURRENT ROOT ────────────────────────────────────
//
// These were `export const` VALUES, computed once when this module first loaded. engine-invocation
// forbids that, and the reason is mechanical rather than tidy: an in-process caller may serve many
// invocations over many roots in ONE process (a single test file drives several — `conformance`,
// `per-call-roots`, `conductor-12`), so a module-scope root is captured by whichever invocation
// loaded the engine first and every later one's reads and writes land in the FIRST one's
// directory. gh#175 is this repository's own instance of the same defect one level
// down — guarding one tree while writing to another.
//
// THE COUNT IS THIRTEEN, and it is derived rather than remembered:
//   rg -n 'path\.join\((engineRoot|conductorDir|changesDir)' scripts/lib/constants.mjs
// The tokens `engineRoot|statePath|conductorDir` cannot reach briefPath, renderStampPath,
// detoursLog, writeConflictsLog, archiveDir, projectMd, claudeMd, changesDir, plansDir or specsDir
// — FIVE of which the engine WRITES — which is exactly how a frozen path survives a sweep that
// names only the root. (The task list says "eleven derived, twelve with ROOT"; the list it prints
// beside that sentence is twelve derived names, and the arithmetic is the list's, not the
// sentence's. Twelve derived plus the root is thirteen.)
//
// Each takes an explicit `root` for callers asking about a tree that is not the invocation's —
// the shape `git.mjs`'s `headAttachment(root = engineRoot())` already had — and defaults to the
// invocation's root, which is what makes every other call site inherit the per-call guarantee for
// free.
export const engineRoot = (ctx = invocation()) => ctx.root;
export const conductorDir = (root = engineRoot()) => recordDir(root);
export const statePath = (root = engineRoot()) => recordFile(root, "state.json");
export const briefPath = (root = engineRoot()) => recordFile(root, "brief.txt");
export const renderStampPath = (root = engineRoot()) => recordFile(root, "render-stamp.json");
export const detoursLog = (root = engineRoot()) => recordFile(root, "detours.log");
export const writeConflictsLog = (root = engineRoot()) => recordFile(root, "write-conflicts.log");
// Distinct from the 1 that every validation failure already uses (14 sites in update-epic.mjs
// alone), so an agent can tell "someone else wrote" from "you passed a bad flag" and retry
// rather than guess.
export const CONFLICT_EXIT_CODE = 9;
// state-file-refuses-to-guess D2: "a file this verb depends on is in a state the engine will not
// guess about; a human fixes the file". Neither a malformed command (1) nor retryable (9). Chosen
// OUTSIDE Node's own documented exit codes: 10 is "Internal JavaScript Run-Time Failure", so a pm
// refusal there would be indistinguishable from a Node bootstrap crash; 11 is unassigned. Shared by
// the unreadable-state refusal and the ambiguous rules-block refusal — the message names the file.
export const UNREADABLE_INPUT_EXIT_CODE = 11;
// spend-budget-and-stuck-loop-guard: `spend-guard` exits 2 while an epic is STOPPED. Distinct from the
// 1 every usage error and refusal uses, so a scripted check can tell "stuck" from "wrong arguments".
// 2 is also Claude Code's hook "block" code, which is why the verb is documented as never to be wired
// into a hook.
export const SPEND_GUARD_STOP_EXIT_CODE = 2;
// The state-file lock (state.mjs saveState, design D4). A save holds it for milliseconds, so a
// writer waits WAIT_MS for a live holder, polling every POLL_MS, and is then refused with the
// conflict exit code — never a lost update. STALE_MS is the age backstop: a lock older than this
// (or dated this far in the future — a backward clock step must not wedge it) is broken whatever it
// records, which is what answers the 0.26.0 objection that a killed session holds a lock forever.
export const STATE_LOCK_WAIT_MS = 2000;
export const STATE_LOCK_POLL_MS = 25;
export const STATE_LOCK_STALE_MS = 30000;
// Size-triggered rotation, never count-based: enforcing "keep the last N entries" means
// reading, filtering and rewriting the file, and this is the failure path of a WRITE guard.
// statSync is O(1) and rename(2) is O(1), so the mechanism never reads the log body.
export const CONFLICT_LOG_MAX_BYTES = 8192;
export const CONFLICT_WARN_THRESHOLD = 3;
export const projectMd = (root = engineRoot()) => path.join(root, "PROJECT.md");
export const claudeMd = (root = engineRoot()) => path.join(root, "CLAUDE.md");
export const changesDir = (root = engineRoot()) => path.join(root, "openspec", "changes");
export const archiveDir = (root = engineRoot()) => path.join(changesDir(root), "archive");
export const plansDir = (root = engineRoot()) => path.join(root, "docs", "superpowers", "plans");
// Where `verify-specs` looks for design documents when no `--root` is given (#93). A DEFAULT
// and never an assumption: nothing scans it, no epic is registered from it, and a repository
// that keeps its designs elsewhere is told the root is absent rather than handed a confidently
// empty report. It sits beside PLANS_DIR because they are the same kind of fact — a convention
// this estate happens to follow — not because the engine reads inside either one.
export const specsDir = (root = engineRoot()) => path.join(root, "docs", "superpowers", "specs");
export const KNOWN_LANES = ["openspec", "superpowers", "claude-code", "decision", "external"];

/** The `--link` vocabulary. It lives HERE, beside every other `KNOWN_*`, because gh#100 was
 *  filed after running `rg 'KNOWN_[A-Z_]+ =' constants.mjs` and getting every enumerated set
 *  except this one — in a repo an agent reads code before fetching a website, so the set has to
 *  land where attention already is.
 *
 *  This is the FLAT list and nothing more. Which types the engine READS, which it WRITES as
 *  protocol state, and which are annotation-only are declared in lib/links.mjs next to the
 *  consumer files that read each one — that adjacency is what makes the vocabulary drift-proof
 *  instead of a second enumeration, and conductor-29 asserts the bands' union is exactly this
 *  array, so the two cannot come apart. */
export const KNOWN_LINK_TYPES = [
  "depends-on", "supersedes", "may-invalidate", "relates-to", "blocks", "resolves-blocker-for",
];

/** THE predicate every site deciding openspec-lane membership goes through.
 *
 *  An absent `lane` IS openspec — `resolveEpics()` has normalized it that way since 0.3.0, so a
 *  lane-less epic renders as openspec-lane on every surface. Three sites nevertheless compared
 *  strictly (`epic.lane === "openspec"`): the archive guard, `missing()`, and
 *  `record-gate-review`'s lane refusal. The result was an epic that LOOKS openspec-lane
 *  everywhere and slips every gate that binds the lane — including, at
 *  `record-gate-review`, being refused the very verdict the archive gate would have demanded of
 *  it, had that gate bound it.
 *
 *  Exported rather than retyped at each site so a site added later inherits the rule: the
 *  archive-drift heal's bypass half is the fourth such site, and the suite's source scan fails a
 *  fifth one written strict. */
export const isOpenspecLane = (epic) => ((epic && epic.lane) || "openspec") === "openspec";

/** A gate verdict carries CHECKABLE evidence when it records the commit range it covered.
 *
 *  THE definition, so the refusal that demands a range and the surfaces that report one
 *  missing can never disagree. A verdict written before these fields existed carries a
 *  free-text `note` instead; it loads unchanged, reports as unevidenced, and is never mined
 *  for a range — parsing that prose is the dependency the fields were added to remove. */
export const gateHasEvidence = (entry) =>
  !!(entry && typeof entry.baseSha === "string" && typeof entry.headSha === "string");

/** THE definition of the WITHDRAWN state: the most recent `withdrawnGateReviews` entry for gate
 *  `n` WHEN gate `n` holds no stored verdict, else null. Every surface that words a withdrawal
 *  calls this; none re-derives it.
 *
 *  A gate with a stored verdict is never withdrawn, whatever its history — re-recording returns
 *  it to normal and the withdrawal stays behind as history. An `ungated` stamp is a stored verdict
 *  too, so a gate carrying one reads `ungated`, never withdrawn, which is what keeps the two
 *  standing-condition kinds disjoint by construction.
 *
 *  Why a distinct state rather than plain absence: a withdrawal MOVES the entry out of
 *  `gateReview.gateN`, so every truthiness reader sees no verdict and the obligation reappears —
 *  the safe direction. But moving alone would make "withdrawn" and "never recorded" read the same,
 *  the collapse 0.38.0's Gate 2 found letting an epic archive cleanly one field over
 *  (`attribution-withdrawn` against `none-attributed`). */
export function withdrawnGate(epic, n) {
  if (!epic) return null;
  if (epic.gateReview && epic.gateReview[`gate${n}`]) return null;
  const mine = (Array.isArray(epic.withdrawnGateReviews) ? epic.withdrawnGateReviews : [])
    .filter(w => w && String(w.gate) === String(n));
  return mine.length ? mine[mine.length - 1] : null;
}

export const NO_GATE_EVIDENCE = "no checkable evidence";

/** The ARTIFACT PATHS a verdict records having reviewed — Gate 1's evidence (gh#177), where a
 *  commit range is Gate 2's.
 *
 *  A SEPARATE predicate from `gateHasEvidence()` above, deliberately and not for tidiness.
 *  `gateHasEvidence()` means "carries a checkable COMMIT RANGE" and two call sites dereference
 *  `entry.headSha` on the line after it passes — archive-gate.mjs's staleness comparison and
 *  integrity's `verdict-range-omits-cited-commits` message. Widening it to admit artifacts would
 *  hand both of them `undefined` and produce a confidently wrong answer in silence, which is the
 *  same defect gh#177 reports one layer down. It stays range-only; this one answers the other
 *  question, and only the RENDERING reads both. */
export const gateArtifacts = (entry) =>
  entry && Array.isArray(entry.artifacts)
    ? entry.artifacts.filter(a => typeof a === "string" && a.trim() !== "")
    : [];

/** The verdicts that may be STORED on `gateReview.gateN`. Deliberately WIDER than the
 *  verdicts an agent may write: `ungated` is the archive-drift heal's record that it flipped a
 *  status with no verdict from anyone, and a verdict meaning "no review happened" must never
 *  be writable by the party whose work would otherwise be reviewed. The agent's list is
 *  `KNOWN_GATE_VERDICTS` in gate-review-writeback.mjs and stays `pass|fail`; widening THAT
 *  list to admit `ungated` for storage's sake defeats the whole rule. */
export const STORABLE_GATE_VERDICTS = ["pass", "fail", "ungated"];

/** The gate numbers a verdict can be recorded against, and withdrawn from. Declared ONCE, here,
 *  because two flags read it — `record-gate-review --gate` and `update-epic
 *  --withdraw-gate-review` — and a vocabulary typed twice is two vocabularies. */
export const KNOWN_GATE_NUMBERS = ["1", "2"];


/** The ONE wording every surface uses for a recorded gate verdict, so PROJECT.md and the brief
 *  cannot drift apart. `extra` carries anything a later capability appends per verdict (the
 *  staleness marking). */
export function gateSummary(entry, extra = "") {
  if (!entry || typeof entry.verdict !== "string") return "—";
  // TWO KINDS OF EVIDENCE, in the order a reader wants them. A range is the stronger claim and
  // wins where both are present; artifacts are what a SPEC review has, and rendering a correct
  // Gate 1 pass as `⚠ no checkable evidence` would move gh#177's wrong record one step on rather
  // than fixing it — a warning that fires on compliance is a warning readers learn to ignore.
  const artifacts = gateArtifacts(entry);
  const evidence = gateHasEvidence(entry)
    ? `${entry.baseSha}..${entry.headSha}`
    : artifacts.length
      ? `${artifacts.length} artifact${artifacts.length === 1 ? "" : "s"}`
      : `⚠ ${NO_GATE_EVIDENCE}`;
  const who = entry.reviewer ? ` · ${entry.reviewer}` : "";
  return `${entry.verdict} (${evidence})${who}${extra}`;
}
// ─────────────────────── releases: the readers both surfaces share ───────────────────────
//
// They live here for the same reason gateSummary() does, and the same reason the tracker
// direction predicates do: `constants.mjs` is the ONE module both emitters already reach.
// `briefing.mjs` may not import `render.mjs` (render imports briefing), and neither may import
// `releases.mjs` (which imports render to re-render after a write) — a reader placed in any of
// those becomes two copies, and two copies of "how many epics are in this release" is exactly
// the disagreement one-way membership was chosen to make impossible.

/** The release named `id`, or null. THE lookup — every reader goes through it so "which
 *  release is this" has one answer. */
export const findRelease = (state, id) =>
  (Array.isArray(state && state.releases) ? state.releases : []).find(r => r && r.id === id) || null;

/** The epics that are IN `release`, read from the one-way membership pointer. */
export const releaseMembers = (epics, releaseId) =>
  (epics || []).filter(e => e && e.release === releaseId);

/** Every release with its two counts, in declaration order — the ONE computation PROJECT.md and
 *  the briefing both render from, so the two surfaces cannot report different numbers for the
 *  same release. `deferred` is carried whole (not just counted) because each entry's reason is
 *  what makes the exclusion legible. */
export function releaseSummaries(state, epics) {
  const releases = Array.isArray(state && state.releases) ? state.releases : [];
  return releases.filter(r => r && r.id).map(r => ({
    id: r.id,
    intent: r.intent || "",
    target: r.target,
    members: releaseMembers(epics, r.id).length,
    deferred: Array.isArray(r.deferred) ? r.deferred : [],
  }));
}

/** The ONE wording for a release line, shared by both surfaces exactly as gateSummary() is. */
export const releaseLine = (s) =>
  `\`${escapeControls(s.id)}\`: ${s.members} epic${s.members === 1 ? "" : "s"}, ${s.deferred.length} deferred`;

export const KNOWN_PLATFORMS = ["claude-code", "hermes", "codex"];

// Each platform's project-instruction file, in the order that platform resolves them.
// First EXISTING file wins (that is the one the platform will actually read); if none
// exist, the LAST entry is created -- it is the most broadly-compatible choice, e.g. a
// fresh Hermes repo gets CLAUDE.md (which Hermes reads as its third fallback and Claude
// Code reads natively) rather than a Hermes-exclusive HERMES.md.
export const PLATFORM_RULES_CHAIN = {
  "claude-code": ["CLAUDE.md"],
  hermes: ["HERMES.md", "AGENTS.md", "CLAUDE.md"],
  codex: ["AGENTS.md"],
};

// Slash-command form per platform. Hermes preserves ':' in plugin command names and
// looks them up by whole key, so the namespace survives -- and the namespace matters:
// Hermes SILENTLY skips a plugin command colliding with a built-in, and it ships a
// built-in `status`. Codex derives command names from prompt-file stems, so it is flat.
export const PLATFORM_COMMAND_PREFIX = {
  "claude-code": "/pm:",
  hermes: "/pm:",
  codex: "/pm-",
};
export const KNOWN_STATUSES = ["untriaged", "queued", "active", "paused", "later", "blocked", "planned", "archived"];

/** The priorities an epic may carry (code review 0.43.0 minors: `--priority banana` was stored).
 *  `P?` is "not yet triaged", the default every registration path writes. The ranking lives in
 *  dependency-order.mjs's PRIORITY_RANK; this is the vocabulary the WRITERS accept. Validated at
 *  input only — a record an older engine wrote with anything else still loads and ranks last. */
export const KNOWN_PRIORITIES = ["P0", "P1", "P2", "P3", "P?"];

/** Is `s` an ISO-8601 date-time a tracker would report as an item's updated time? (code review
 *  0.43.0 minors: a non-date `--external-updated-at` watermark was accepted, and a watermark that is
 *  not a time compares against nothing.) The SHAPES real trackers emit, and only those:
 *    GitHub  2026-09-25T12:00:00Z          Linear  2026-09-25T12:00:00.000Z
 *    Jira    2026-09-25T12:00:00.000+0000  (an offset with no colon) — and `+00:00` with one.
 *  Seconds and a fraction are optional; the zone is REQUIRED, because a zoneless time means
 *  different instants on different machines. `Date.parse` alone is not the test: it accepts
 *  "Sep 25 2026" and rolls 2026-02-30 over to March, so the fields are checked against the
 *  calendar themselves. */
export function isIsoTimestamp(s) {
  if (typeof s !== "string") return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-](\d{2}):?(\d{2}))$/.exec(s);
  if (!m) return false;
  const [, y, mo, d, h, mi, sec = "00", , oh = "00", om = "00"] = m;
  const days = new Date(Date.UTC(Number(y), Number(mo), 0)).getUTCDate();
  return Number(mo) >= 1 && Number(mo) <= 12 && Number(d) >= 1 && Number(d) <= days &&
    Number(h) <= 23 && Number(mi) <= 59 && Number(sec) <= 59 && Number(oh) <= 23 && Number(om) <= 59;
}

/** The ONE refusal text for each of the two value checks above, so add-epic, update-epic, add-many
 *  and record-tracker-refresh cannot word them four ways. `where` prefixes a batch entry's id.
 *  Returns null when the value is acceptable. */
export function priorityValueError(v, where = "--priority") {
  return KNOWN_PRIORITIES.includes(v) ? null
    : `${escapeControls(where)} must be one of ${KNOWN_PRIORITIES.join("|")} (got ${escapeControls(JSON.stringify(v))})`;
}
export function timestampValueError(v, where = "--external-updated-at") {
  return isIsoTimestamp(v) ? null
    : `${escapeControls(where)} must be an ISO-8601 timestamp with a zone, as the tracker reports it — e.g. ` +
      `2026-09-25T12:00:00Z or 2026-09-25T12:00:00.000+0000 (got ${escapeControls(JSON.stringify(v))})`;
}

// ─────────────────────── the shared epic-flag registry ───────────────────────
//
// The ONE declaration of the flag surface the epic-writing commands share. It lives here
// because constants.mjs is the leaf every one of them already reaches, and because four
// separate capabilities in this release add flags to those commands: grown four times, in
// each command's own literal, whichever landed first would reject the others' flags BY NAME
// (an unlisted flag exits 1). Grown once, they compose.
//
// Per entry:
//   flag      the CLI flag, WITHOUT the leading `--`.
//   key       the epic's STATE key this flag writes, or null where the command consumes the
//             flag in its own logic instead of copying a value onto a key (`--story`/`--done`
//             are a control pair; `--add-story` appends a constructed object).
//   commands  the commands that accept it. An open list of names rather than an enum, so a
//             later capability can register a flag on a command this release never touched.
//   repeats   true = accumulates into an array across repeated `--flag value` occurrences.
//             parseFlags() reads this PER CALL (see repeatableFlags() in add-epic.mjs), so
//             setting it here is the only edit needed to make a flag repeat.
//   write     how the value reaches `key` — "replace" (the default), "append", or "custom"
//             where the command owns the write entirely. Declared, not yet dispatched on:
//             it is here so a capability adding an appending flag states the shape once.
//   valueless true = this flag is a BOOLEAN and legitimately carries no value. Absent (the
//             default) means the flag is VALUE-BEARING, and every write surface refuses a
//             valueless or blank occurrence of it — see requireFlagValues() in add-epic.mjs.
//             This is the #149 rule, and it lives HERE rather than in each command because
//             every command previously carried its own hand-written list of the flags it
//             happened to check: `add-epic` checked three, `update-epic` checked four,
//             `record-gate-review` checked none. Same flag, same row, three behaviours.
//             DELIBERATELY one-directional: a value-bearing flag refuses a missing value, and
//             a `valueless` flag is merely EXEMPT — `--done true` is not made an error here,
//             because tightening that is a second behaviour change and belongs to its own
//             change (the precedent `--spec` set, which is why #149 exists as its own issue).
//             The discriminator is this marker and never `key`: ten value-bearing rows carry
//             `key: null` because the command owns the write.
//   requires  the phrase completing "conductor: --<flag> requires ___" when the value is
//             missing. Defaults to "a value". Carried on the ROW so a bespoke refusal one
//             command grew — `--link` pointing at `--clear-links`, `--wont-do` demanding a
//             reason — reaches EVERY command that accepts the flag, instead of being a second
//             behaviour on a second surface. That asymmetry is the whole subject of #149.
//   nullable  true = ABSENCE of this field is a legal, meaningful state, so the field is
//             reachable by `update-epic --clear <flag>`. The accepted set of that flag and the
//             test asserting it is complete are BOTH derived from this marker, so a field
//             declared nullable with no clearing path fails the suite rather than shipping
//             without one — which is the whole reason nullability is DECLARED here rather than
//             implied by a hand-maintained list inside the clearing flag.
//   clearNote what UNSETTING this field costs BEYOND the field itself — printed on stderr by
//             `--clear` when a value was actually removed. Carried on the ROW rather than in the
//             clearing code for the same reason `setOnly` is: the consequence belongs to the
//             field, and a `switch` in one command is a second place to keep it current. Only
//             the two fields that hold or key on ANOTHER RECORD carry one today (`parent` is an
//             epic id; `externalUrl` is the sync procedure's dedup key), which is the DATA half
//             of the call-site sweep: a removal path for a cross-record pointer is not the same
//             operation as a removal path for free text, and must not be silent.
//   setOnly   the REASON this settable field is deliberately NOT clearable, in the registry
//             beside the marker rather than in prose no test can read. Exactly one of
//             `nullable`/`setOnly` is required on every SETTABLE row (`update-epic` in
//             `commands`, a non-null `key`, not `valueless`) — an undeclared row is the
//             population the requirement is about, so silence must not pass.
//   engineWritten
//             true = this row describes a field the ENGINE writes and NO caller may type. It is
//             in no allowlist, in no help surface and in no value-bearing sweep — `flagsFor()`,
//             `epicFlagsFor()`, `cliFlagsFor()` and `valueBearingFlagsFor()` all drop it — so
//             `--created-at 2020-01-01` is refused as an unknown flag rather than accepted and
//             written by nothing, which is #79's shape.
//             It is HERE anyway, rather than nowhere, because CLEARING is a real operation on
//             these fields and the registry is where clearability is declared: `nullable: true`
//             plus a `clearNote` makes `--clear <flag>` reach it, and a `setOnly` reason states
//             why a field has no clearing path where it has none. gh#181: `recover-created-at`
//             deliberately never overwrites a date already present and nothing removed one, so a
//             WRONG registration date was permanent and correctable only by the hand-edit this
//             tool forbids by name everywhere else.
//             `setOnly` on an engine-written row is a slight stretch of that word — the field is
//             not settable by a caller either — and it is reused deliberately: the requirement
//             test reads `setOnly`, and a second reason-field name would be a second place to
//             look for the same sentence.
//
// `key` is carried EXPLICITLY rather than derived from `flag`, because the mapping is already
// non-identity today (`--plan` → planPath, `--link` → links, `--external-id` → externalId) and
// any derivation rule would just be a second place to get it wrong. add-many's accepted BATCH
// keys are exactly the `key` of every entry naming `add-many` — which is why a batch document
// is written in state keys (`externalId`) and not flag names (`external-id`).
/** The phrase a refusal ends in when a REASON is missing. Declared once and read by rows in
 *  BOTH tables below: `update-epic --reason`, `release --reason` and `push-detour --reason` all
 *  demand the same thing for the same reason, and the words must not fork across two tables the
 *  way the RULE itself forked across two commands before #149. */
export const REASON_REQUIRES = "a non-empty reason";

/** THE two epic fields the inward-sync dedup compares, and which of them is which.
 *
 *  DECLARED rather than left as two literals inside add-epic's predicate, for the same reason
 *  EPIC_SOURCE_ARTIFACTS and epicReferences() are declarations: a nullable field that another
 *  record — or another procedure — keys on must not be clearable in silence, and the test that
 *  enforces that has to DERIVE its population instead of listing it. `primary` is compared when
 *  both sides carry one; `fallback` only when neither does, because a bare item number is unique
 *  within one tracker and not across two. addEpic() reads these names, so the declaration is
 *  load-bearing and cannot rot into decoration.
 *
 *  Not a flat array: the asymmetry between the two IS the rule, and an array would leave it to be
 *  re-derived from position by every reader. */
export const EPIC_DEDUP_KEYS = { primary: "externalUrl", fallback: "externalId" };

/** THE JOB ROLES (execution-profile-planning-and-light-roles D1), declared ONCE and early in the file
 *  because the epic-flag table below renders its help text from this list when the module evaluates.
 *  Lifecycle order is print order. The spend ledger's `role` vocabulary is this same list. */
export const KNOWN_JOB_ROLES = ["plan", "implement", "test", "review", "mechanical", "rudimentary"];
/** The built-in default `{model, effort}` per job role (D2): the last layer of resolution, applied at
 *  READ time and NEVER written to state, so a stored value is always something someone chose. A model
 *  without an effort is invalid (haiku takes none). Frozen, and one key per role. */
export const DEFAULT_ROLE_MODELS = Object.freeze({
  plan: Object.freeze({ model: "opus", effort: "high" }),
  implement: Object.freeze({ model: "sonnet", effort: "medium" }),
  test: Object.freeze({ model: "sonnet", effort: "low" }),
  review: Object.freeze({ model: "opus", effort: "high" }),
  mechanical: Object.freeze({ model: "sonnet", effort: "low" }),
  rudimentary: Object.freeze({ model: "haiku" }),
});

export const EPIC_FLAGS = [
  { flag: "id", key: "id", commands: ["add-epic", "add-many"] },
  { flag: "title", key: "title", commands: ["add-epic", "update-epic", "add-many"],
    setOnly: "an epic with no title renders as a bare id on every surface — absence is a broken record, not a legal state" },
  // `lane` and `plan` are settable AFTER creation as well as at it. A mis-routed epic used to be
  // correctable in exactly one way — remove it and register it again — which discards its start
  // time, its gate verdicts, its links and its stories. Both are validated on `update-epic`
  // against the same lists creation validates against, so the two surfaces cannot admit
  // different values.
  { flag: "lane", key: "lane", commands: ["add-epic", "update-epic", "add-many"],
    placeholder: KNOWN_LANES.join("|"),
    setOnly: "an ABSENT lane is normalized to openspec (isOpenspecLane), so clearing it would not remove the lane — it would silently re-route the epic" },
  { flag: "priority", key: "priority", commands: ["add-epic", "update-epic", "add-many"],
    placeholder: KNOWN_PRIORITIES.join("|"),
    setOnly: "priority is what orders the backlog; an epic carrying none has no place in it" },
  { flag: "status", key: "status", commands: ["add-epic", "update-epic", "add-many"],
    placeholder: KNOWN_STATUSES.join("|"),
    setOnly: "a status outside KNOWN_STATUSES is exempt from every status rule — the unknown-status integrity check exists because that state is broken, and an ABSENT status is its limiting case" },
  { flag: "parent", key: "parent", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    clearNote: "it leaves the hierarchy — `plan-hierarchy --parent <that id>` will no longer batch it, and it renders at the top level. Re-attach with --parent <id>" },
  { flag: "external-id", key: "externalId", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    clearNote: "it is the FALLBACK half of the dedup key (EPIC_DEDUP_KEYS) — compared when neither side carries a URL — so a URL-less mirrored item can be registered again as a NEW untriaged epic on the next sync. Re-attach with --external-id <key>" },
  { flag: "external-url", key: "externalUrl", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    clearNote: "it is the PRIMARY dedup key (EPIC_DEDUP_KEYS) the inward sync procedure matches on, so the linked item can be mirrored again as a NEW epic on the next sync. Clear it only when the epic is genuinely no longer mirrored" },
  // CLEARING THESE TWO UN-CLAIMS AN ON-DISK SOURCE ARTIFACT, which is the whole reason
  // source-artifacts.mjs exists: `sync` skips a plan or spec an epic already claims, and an epic
  // that stops claiming one makes it registerable again. Gate 2 reproduced it — attach a plan,
  // sync skips it, `--clear plan`, sync registers it as a fresh untriaged epic — and the note is
  // what makes that visible at the moment of the clear rather than an hour later.
  { flag: "plan", key: "planPath", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    clearNote: "the epic stops CLAIMING that plan, so the next `sync` registers the file as a NEW untriaged epic. No sync-ignore tombstone is written, deliberately: `remove-epic` tombstones because the epic is GONE, whereas this epic survives and clearing may well mean \"let sync find this plan's real owner\". Re-attach with --plan <path>" },
  // The DESIGN DOCUMENT the epic's work was drawn from (#92) — provenance, and many-to-one on
  // purpose: a design too large for one implementation plan yields N epics that all name it.
  // Registered on all three surfaces for the reason `--plan` is: an association settable only
  // at creation is unreachable for every epic that already exists, which is what kept #64/#69
  // unfixable. Nothing infers progress from it; see EPIC_SOURCE_ARTIFACTS in
  // lib/source-artifacts.mjs for the family it joins.
  { flag: "spec", key: "specPath", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    clearNote: "the epic stops CLAIMING that design document, so the next `sync` registers the file as a NEW untriaged epic and this epic drops out of its coverage count. No sync-ignore tombstone is written, for the same reason `--clear plan` writes none. Re-attach with --spec <path>" },
  { flag: "link", key: "links", commands: ["add-epic", "update-epic", "add-many"], repeats: true, write: "append",
    requires: "a \"<type>:<epic>[:<reason>]\" value — to empty an epic's links, say so with --clear-links",
    placeholder: "type:epic[:reason]",
    setOnly: "`--clear-links` is the GRANDFATHERED clearing form and is required in ONE invocation alongside --link for the atomic repair of a malformed link — a shape the generic --clear cannot express" },
  // Emptying the links array is its OWN named flag, and it is the one field that keeps a
  // dedicated one. A VALUELESS `--link` parsed as `[true]`, was filtered to `[]` by
  // parseLinkFlags, and silently wiped every link — the destructive reading of what looks like a
  // typo. `--clear-links` says what it does; the valueless `--link` is refused and points here.
  //
  // It is NOT a duplicate of the generic `--clear`: the two are combinable-with-`--link` and
  // not, respectively, and that difference is the atomic repair. See the `link` row's `setOnly`.
  { flag: "clear-links", key: "links", commands: ["update-epic"], write: "custom", valueless: true },
  // The GENERIC clearing form. Repeatable and VALUE-BEARING — it names the FLAG spelling of the
  // field to unset (`--clear plan`, never `--clear planPath`; the `key` note above warns those
  // are two namespaces). Its accepted set is the `nullable: true` marker on the rows themselves,
  // so a field declared nullable later is reachable the moment its row says so.
  //
  // The `placeholder` names the SHAPE and deliberately does NOT enumerate the legal values: the
  // legal values are the nullable rows of this very array, and a literal enumeration here would
  // be the hand-typed list that went stale on `--outcome`. A placeholder that enumerates nothing
  // cannot go stale. The refusal in update-epic.mjs prints the live set at the moment it refuses.
  //
  // `repeats: true` reaches parseFlags through repeatableFlagNames()'s GLOBAL union, so
  // `set-lane-routing --clear` (VERB_FLAGS below, valueless) now arrives as `[true]` rather than
  // bare `true`. That is fine — lane-routing.mjs asks `if (f.clear)` and `[true]` is truthy — but
  // a later tightening of that test to `=== true` would break it silently.
  { flag: "clear", key: null, commands: ["update-epic", "release"], repeats: true, write: "custom",
    requires: "the FLAG NAME of a field to unset, e.g. --clear plan", placeholder: "field" },
  // `description` and `notes` are DISTINCT and neither substitutes for the other: a description
  // is durable rationale (why this epic exists, what would make it worth revisiting), replaced
  // wholesale when set again; notes are an append-only trail that reads as activity. Both are
  // valued, and collapsing them would lose one of the two readings. `description` is a plain
  // string, so `add-many`'s string copy carries it unchanged; `notes` deliberately is NOT an
  // `add-many` flag — its state shape is an array of {at, actor, text} entries the batch loop
  // would silently drop, and rejecting the key by name is the whole point of #79.
  { flag: "description", key: "description", commands: ["add-epic", "update-epic", "add-many"], nullable: true },
  // project-boards (epic-annotation). One-line fields beside `description`, never a truncation of it: a board needs ONE
  // line. Validated by lib/epic-summary.mjs on every surface (one line, 200 and 300 characters), and clearable.
  { flag: "summary", key: "summary", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    requires: "one line of at most 200 characters" },
  { flag: "why-now", key: "whyNow", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    requires: "one line of at most 300 characters" },
  // release-planning-taxonomy (spec non-goals): ONE non-goal shape on four records, added by `--add-non-goal` (repeatable; on an epic the
  // batch key is the `nonGoals` array of strings) and removed by `--remove-non-goal "nN:<why>"` (inline reason, split at the first
  // colon, NOT repeatable: one reason never covers two records — design D5). `release` is listed because the row is the release's
  // too; `mission` and `initiative` carry their own rows in VERB_FLAGS.
  { flag: "add-non-goal", key: "nonGoals", commands: ["add-epic", "update-epic", "add-many", "release"], repeats: true, write: "append",
    requires: "one line of at most 300 characters",
    setOnly: "non-goals are a RECORD of what was ruled out — a removal is marked with `--remove-non-goal \"nN:<why>\"` and kept, and a bulk clear would erase the record that marking exists to keep" },
  // `repeats: true` so a repeat ARRIVES as an array and is refused by name ("not repeatable") rather than keeping the last value silently.
  { flag: "remove-non-goal", key: null, commands: ["update-epic", "release"], write: "custom", repeats: true,
    requires: "\"nN:<why>\" (a non-goal id and the reason it is removed)", placeholder: "nN:<why>" },
  // release-planning-taxonomy (spec epic-annotation): the planning fields, through lib/epic-planning.mjs on all three surfaces. Each scalar is
  // nullable (`--clear <flag>`; clearing `initiative` also removes `initiativeJoinedAt`). The secondary list is appended by
  // `--secondary-initiative` (repeatable) and shortened by its own inverse, `--remove-secondary-initiative`.
  // `release` shares the row: `release <id> --initiative <id>` names the release's primary, written by the verb itself (key `initiative` on the RELEASE).
  { flag: "initiative", key: "initiative", commands: ["add-epic", "update-epic", "add-many", "release"], nullable: true, requires: "a recorded initiative id",
    clearNote: "it no longer counts as serving that initiative (it reads as `unaligned` in a release's split unless it is `health`), its `initiativeJoinedAt` is removed, and the challenge warning applies again when it next leaves `untriaged`. Re-attach with --initiative <id>" },
  { flag: "secondary-initiative", key: "secondaryInitiatives", commands: ["add-epic", "update-epic", "add-many"], repeats: true, write: "append",
    requires: "a recorded initiative id",
    setOnly: "the secondary list is shortened one entry at a time with `--remove-secondary-initiative <id>`, never cleared in bulk" },
  { flag: "remove-secondary-initiative", key: null, commands: ["update-epic"], repeats: true, write: "custom", requires: "a secondary initiative id of this epic" },
  { flag: "kind", key: "kind", commands: ["add-epic", "update-epic", "add-many"], nullable: true, placeholder: "initiative-work|health",
    clearNote: "it counts by its effective kind again: a `claude-code` epic reads `initiative-work` when it names an initiative and `health` otherwise, any other epic reads as unaligned unless it names an initiative. Re-set with --kind initiative-work|health" },
  { flag: "off-mission-reason", key: "offMissionReason", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    requires: "one line of at most 300 characters",
    clearNote: "the recorded answer to \"does this serve the mission?\" is gone, so the agent may challenge the epic again. Re-record with --off-mission-reason \"<why>\"" },
  { flag: "off-initiative-reason", key: "offInitiativeReason", commands: ["add-epic", "update-epic", "add-many"], nullable: true,
    requires: "one line of at most 300 characters",
    clearNote: "the recorded answer to \"does this serve its release's initiative?\" is gone, so the challenge warning applies again when it next leaves `untriaged`. Re-record with --off-initiative-reason \"<why>\"" },
  // spec-sync-waive-for-skip-specs. The ONE record that a delivered change's archived spec deltas were
  // INTENTIONALLY not applied to the main specs (an archive taken with `openspec archive --skip-specs`).
  // The value IS the reason, so a waiver cannot be recorded without one. `delivered-epic-spec-deltas-absent`
  // (spec-sync.mjs inSpecSyncScope) stops reporting an epic that carries it. Nullable: `--clear
  // spec-deltas-waived` is the inverse, and the check reports the epic again. update-epic only — a waiver
  // judges an archive that already happened, so no creation surface has one to carry.
  { flag: "spec-deltas-waived", key: "specDeltasWaived", commands: ["update-epic"], nullable: true,
    requires: REASON_REQUIRES,
    clearNote: "`delivered-epic-spec-deltas-absent` reports this epic again if its archived spec deltas are absent from the main specs. Re-record with --spec-deltas-waived \"<why>\"" },
  // openspec-gate1-guard-on-apply. The ONE record that an openspec-lane epic was activated WITHOUT a passing Gate 1
  // on purpose (see gate1-guard.mjs). The value IS the reason, so a waiver cannot be recorded without one.
  // Nullable: `--clear gate1-waived` is the inverse and puts the epic back under the activation guard.
  // update-epic only — a waiver judges a transition, so a creation surface (which refuses instead) has none.
  { flag: "gate1-waived", key: "gate1Waived", commands: ["update-epic"], nullable: true,
    requires: REASON_REQUIRES,
    clearNote: "the activation guard refuses this epic again if its change is on disk with no passing Gate 1. Re-record with --gate1-waived \"<why>\"" },
  { flag: "notes", key: "notes", commands: ["add-epic", "update-epic"], write: "append",
    setOnly: "an APPEND-ONLY trail — each entry records what was said and when, so removing one would edit history rather than clear a value" },
  // The tracker's OWN updated timestamp as of the last time the agent read that item's content
  // — never a local clock reading, and never advanced by merely seeing the item in a list
  // response. Registered on all three surfaces because a bulk-mirrored epic that carries no
  // watermark instantly pollutes the "never re-read" count the brief reports.
  { flag: "external-updated-at", key: "externalUpdatedAt", commands: ["add-epic", "update-epic", "add-many"], nullable: true },
  // record-gate-review's CONTROL flags. Pre-existing — the command read them long before this
  // registry existed — and registered here anyway, because an allowlist that omits the two
  // flags every invocation carries would reject the command's own usage line. Registering them
  // is what makes the allowlist usable at all; leaving them out would be the second, parallel
  // list `epic-annotation` forbids, spelled as an exception instead of as an array.
  { flag: "gate", key: null, commands: ["record-gate-review"], write: "custom", placeholder: "1|2" },
  // `verdict` and `reviewer` are SHARED with record-cross-spec-review, the RELEASE-scope gate:
  // registered by adding a command name to the entry that already exists, never by giving that
  // verb a literal list of its own. This is the registry doing the job it was built for — a
  // shared allowlist four capabilities each needed to grow was one of the five Criticals that
  // motivated the release gate, and growing it here costs one array element.
  { flag: "verdict", key: null, commands: ["record-gate-review", "record-cross-spec-review"], write: "custom",
    placeholder: "pass|fail" },
  // record-gate-review's evidence flags. They live in this registry because it is the single
  // declaration of the flag surface every epic-WRITING command shares, and recording a verdict
  // writes an epic. `key` is null on all three: they land nested under `gateReview.gateN`
  // rather than on a top-level epic key, so the command owns the write.
  { flag: "base-sha", key: null, commands: ["record-gate-review"], write: "custom",
    placeholder: "a sha — REQUIRED for a gate 2 verdict (pass or fail), optional otherwise" },
  { flag: "head-sha", key: null, commands: ["record-gate-review"], write: "custom",
    placeholder: "a sha — REQUIRED for a gate 2 verdict (pass or fail), optional otherwise" },
  // GATE 1's evidence, and the reason the sha pair above stopped being unconditional (gh#177).
  // Gate 1 is the SPEC review and runs before the `openspec-apply-change` skill, so at the moment its verdict is
  // truthful there is by construction no implementation range to point at — the emitted procedure
  // says reviewers are dispatched "on the artifacts (file paths, not a SHA range)". A required
  // field satisfiable only with a value of the wrong kind produces a confidently wrong record:
  // 0.40.0's own Gate 1 recorded its ARTIFACT commits, which every consumer that reads
  // `baseSha..headSha` as an implementation range then read as one.
  //
  // Repeatable — a spec review reads a set of files, and one path per invocation would be the
  // `--attribute-commit` overwrite defect at a second flag.
  //
  // BARE PATHS, no digest. record-cross-spec-review hashes its spec set because it COMPARES the
  // hashes later and marks the verdict stale; nothing compares a gate-1 digest today, and a
  // digest nothing compares is a record that LOOKS like staleness detection and is not — the same
  // shape as the defect this fixes. Recording what was reviewed is the honest half; the
  // comparator is its own change.
  //
  // NOT EXEMPTED FROM `integrity`'s `gate-recorded-as-bookkeeping` ARM 1, and that is a decision
  // rather than an omission: that arm exempts a verdict carrying a checkable COMMIT RANGE, and
  // widening the exemption to artifacts would turn off a live check for the gate that no longer
  // has to carry a range. A correctly run Gate 1 cannot trip it — it is recorded before the
  // commits exist, so `reviewedAt < mergedAt` — and a Gate 1 RE-recorded after the work merged
  // is exactly the case the arm is asking about.
  //
  // ITS INVERSE, stated because this change's whole subject is inverses that were never shipped:
  // there is no `--clear-artifacts`, and one would be wrong. A verdict is corrected by RECORDING
  // IT AGAIN — the write below supersedes, never destroys, so the prior evidence stays readable
  // under `superseded` — and an artifact list edited out from under a recorded verdict would
  // leave a pass claiming to have covered something nobody can see.
  { flag: "artifact", key: null, commands: ["record-gate-review"], repeats: true, write: "custom",
    requires: "a path the reviewer actually read",
    placeholder: "path — the gate 1 evidence, repeatable" },
  { flag: "reviewer", key: null, commands: ["record-gate-review", "record-cross-spec-review"], write: "custom" },
  // Attribution is an EXPLICIT array of hashes the agent supplies, and the engine infers it
  // from nothing else — not the files a commit touches, not an epic id in a commit message.
  // Deriving it from touched files would make the archive move (which relocates every file a
  // change owns) the last attributed commit, and every verdict stale at the exact instant the
  // archive gate reads it.
  // `repeats: true` is load-bearing, not decoration: parseFlags OVERWRITES a non-repeatable
  // flag on each occurrence, so `--attribute-commit <a> --attribute-commit <b>` would exit 0
  // having silently kept only <b> — two attributed hashes becoming one, with the ORDER that
  // gives the array its meaning quietly destroyed.
  { flag: "attribute-commit", key: "attributedCommits", commands: ["update-epic"], repeats: true, write: "append",
    setOnly: "`--withdraw-commit` is the declared inverse and it RECORDS the withdrawal in a sibling field; a bulk clear would erase the record a correction exists to keep" },
  // #166 — the EXIT from an append-only array. Append-only is right and stays: order carries
  // meaning (landing order), and a recorded Gate 2 headSha must reach every entry. But
  // "cannot be reordered or de-duplicated" is a different claim from "can never be corrected",
  // and the second was inherited rather than decided. A `git reset` is a normal operation, and
  // the gate procedure requires attributing at the moment of each commit — so an attribution can
  // outlive its commit through no error of process, and every escape was worse than the problem:
  // hand-edit state.json (forbidden here), tag the orphan (makes a false record permanent and
  // reachable), or remove-epic (destroys the disposition, links and stories).
  //
  // Repeatable, because one reset can strand several shas at once. The withdrawal is RECORDED in
  // a SIBLING field rather than erased — a correction is a judgment, and this record keeps
  // judgments — and the sibling is what keeps the endpoint rule intact.
  { flag: "withdraw-commit", key: null, commands: ["update-epic"], repeats: true, write: "custom",
    requires: "the sha to withdraw", placeholder: "a sha this epic attributed" },
  // Its OWN reason flag, not `--reason`. Gate 2 found the collision: `--reason` already serves the
  // DISPOSITION, so a withdrawal forced to borrow it silently rewrote why the epic was delivered,
  // and rendered that way in PROJECT.md. Two records, two reasons, two flags.
  { flag: "withdrawal-reason", key: null, commands: ["update-epic"], write: "custom",
    requires: "why the attribution (--withdraw-commit) or the gate verdict (--withdraw-gate-review) is being withdrawn" },
  // gate-verdict-withdrawal — the INVERSE of `record-gate-review`, which was the one record in
  // state.json with none. Re-recording REPLACES a verdict; nothing could say a verdict does not
  // belong on this epic at all (cfdude/pm#192: a verdict copied onto a tracker mirror was
  // recoverable only because the write was still uncommitted). The entry MOVES, whole, into the
  // sibling `withdrawnGateReviews[]` — recorded, never erased — and its reason is
  // `--withdrawal-reason`, the flag `--withdraw-commit` already owns, never the disposition's.
  //
  // REPEATABLE, and load-bearing: parseFlags OVERWRITES a flag not declared `repeats`, so
  // `--withdraw-gate-review 1 --withdraw-gate-review 2` would silently withdraw only Gate 2 —
  // the `--attribute-commit` loss one row up, at a third flag.
  { flag: "withdraw-gate-review", key: null, commands: ["update-epic"], repeats: true, write: "custom",
    requires: "the gate whose verdict is withdrawn (1 or 2)", placeholder: "1|2" },
  // The interactive archive verb's disposition. `key` is `disposition` for both: they are two
  // halves of ONE record the verb builds and writes together, never two epic fields.
  { flag: "outcome", key: "disposition", commands: ["update-epic"], write: "custom",
    placeholder: "delivered|killed|superseded|abandoned|declined|unreconstructable",
    setOnly: "work ENDS by recording a disposition, never by removing one — `--correct-disposition` supersedes a recorded outcome and keeps the one it replaced" },
  // Also `release`'s: an exclusion's reason IS a disposition reason — the same required-reason
  // rule at a fourth scope — so it shares this entry rather than getting a second one under the
  // same name, which epicFlagsFor() would then project twice.
  { flag: "reason", key: "disposition", commands: ["update-epic", "release"], write: "custom",
    requires: REASON_REQUIRES,
    setOnly: "the reason is half of a disposition record; clearing it would leave an outcome asserting something nobody explained — the silence the required reason removes" },
  // The deferral assertion. Three flags, ONE record: `--deferral` names work that moved to a
  // registered epic, `--declined-deferral` records a deliberate decline with its reason, and
  // `--no-deferrals` is the explicit "there are none" — which must be sayable, or an absence
  // is indistinguishable from never having looked.
  { flag: "deferral", key: "deferralAssertion", commands: ["update-epic"], repeats: true, write: "custom",
    // `::` is accepted here too (gh#179). The stricter separator is safe to accept everywhere —
    // an epic id cannot contain a colon, so first-colon was never wrong for this flag; what was
    // wrong is that a caller who had just used `--declined-deferral` had no way to guess it.
    placeholder: "epicId:artifact section (or ::)",
    setOnly: "an assertion that was made is a record somebody wrote; re-archiving with --correct-disposition is how it is corrected, and clearing it would make an absence indistinguishable from never having looked" },
  { flag: "declined-deferral", key: "deferralAssertion", commands: ["update-epic"], repeats: true, write: "custom",
    // The double colon is DELIBERATE and it was invisible at the call site, which is gh#179's
    // actual complaint: both halves here are free text, so first-colon truncates a <what> that
    // carries one. The placeholder now says why, because the reasoning being sound does not help
    // a caller who cannot see it.
    placeholder: "what::why not — :: since <what> may hold a colon",
    setOnly: "same record, same rule as --deferral: a decline that was recorded is corrected through the archive, never removed" },
  { flag: "no-deferrals", key: "deferralAssertion", commands: ["update-epic"], write: "custom", valueless: true },
  // The handoff. Lands on the disposition record rather than a field of its own — "where the
  // work went" is part of how this epic ended, not a separate fact about it.
  { flag: "carried-to", key: "disposition", commands: ["update-epic"], write: "custom",
    setOnly: "where the work went is part of the disposition record, and shares its rule: corrected at the archive, never removed" },
  // The CORRECTION of an already-recorded agent disposition (#130). Value-bearing on purpose:
  // its value is why the recorded record was wrong, so the justification is required by the
  // flag's own shape rather than by a second flag — the same form `--wont-do "<reason>"` takes.
  // `update-epic` only: a creation path has no prior judgment to correct.
  { flag: "correct-disposition", key: "disposition", commands: ["update-epic"], write: "custom",
    setOnly: "the correction's own justification is kept BESIDE the record it supersedes — removing it would leave a superseded disposition nobody explained" },
  // Release planning. The `release` verb writes exactly ONE epic key — `release`, the one-way
  // membership pointer — and its other flags shape the release object itself, so they carry a
  // null key exactly as record-gate-review's evidence flags do.
  //
  // `--intent` is ALREADY repeatable at the parser (it is set-tracker's flag, and parseFlags'
  // repeatable set is a global union across every subcommand, not a per-verb list), so it
  // arrives as an array here whatever this registry says. Declared `repeats: true` rather than
  // left to look single-valued: a reader comparing this entry against what `parseFlags` hands
  // the verb must not find the two disagreeing. A release has ONE intent, so the verb takes the
  // last value — see lastStr() in releases.mjs.
  { flag: "intent", key: null, commands: ["release"], repeats: true, write: "custom" },
  { flag: "target", key: null, commands: ["release"], write: "custom" },
  { flag: "member", key: "release", commands: ["release"], repeats: true, write: "custom",
    placeholder: "epicId" },
  // The exclusion. `--defer <epicId> --reason "<why>"` records one epic cut from one release,
  // so `--defer` is deliberately NOT repeatable: a repeatable `--defer` with a single `--reason`
  // would silently attach one reason to several exclusions, which is the reason-bearing record
  // saying something nobody wrote.
  //
  // gh#179 — THE INLINE PAIR. Deferral is one concept expressed by three flags across two verbs,
  // and no two of them agreed on how the pair is written: `--defer` took its reason out-of-band
  // through `--reason` while `--deferral` and `--declined-deferral` took theirs inline, and those
  // two differed by a colon. So `--defer` now also accepts `<epicId>:<reason>` — FIRST colon,
  // exactly `--deferral`'s rule and correct for the same reason: the left half is an epic id and
  // cannot contain one. The out-of-band form keeps working unchanged; supplying BOTH is refused
  // rather than resolved by last-wins, because two reasons for one record is a question, not a
  // default.
  //
  // Still NOT repeatable. The inline reason removes the hazard that made it non-repeatable, so
  // the original rationale no longer holds — but making it repeatable is a separate behaviour
  // change with its own inverse questions, and this change is already the change about inverses.
  { flag: "defer", key: null, commands: ["release"], write: "custom",
    placeholder: "epicId[:why it was cut]" },
  // gh#178 — THE TWO INVERSES. `--member` and `--defer` shipped with none, so an epic added to
  // the wrong release, or cut and then pulled back into scope, had no verb-level way out and the
  // only remaining path was hand-editing `.conductor/state.json`.
  //
  // Each REQUIRES a reason, and the reason LANDS: it is appended to the release's `amendments[]`
  // — a reason demanded and then discarded would be worse than one never demanded. `--undefer`
  // additionally keeps what the exclusion used to say (`was`), because a recorded judgment must
  // never disappear silently.
  //
  // Same inline pair as `--defer` above, same first-colon rule, same `--reason` fallback, and
  // NON-REPEATABLE for the same reason `--defer` is: one removal per invocation, so a single
  // `--reason` can never be spread silently across several records.
  { flag: "unmember", key: null, commands: ["release"], write: "custom",
    requires: "\"<epicId>:<why it is not in this release>\" (or --reason)",
    placeholder: "epicId[:why it is not in this release]" },
  { flag: "undefer", key: null, commands: ["release"], write: "custom",
    requires: "\"<epicId>:<why it is back in scope>\" (or --reason)",
    placeholder: "epicId[:why it is back in scope]" },
  // THE DELIVERY MARKER (release-in-flight-rule-needs-decision). `integrity`'s
  // `delivered-release-epic-left-open` had to GUESS whether a release had delivered, from its members. This
  // records the fact: `--deliver` sets `release.delivered = {recordedAt}`, `--undeliver` removes it (back to
  // the member-derived reading). Both are BOOLEANS, so they are valueless, and mutually exclusive.
  // project-boards (release-planning). The plan fields: one-line text (400), a non-negative order, a semver size. Each has
  // `--clear <field>` as its inverse (the `clear` row above lists `release`). `here` is a RESERVED release id, so
  // `release here <id> [--text] [--next]` and its valueless inverse `--clear-here` are a verb branch (releases.mjs).
  { flag: "theme", key: null, commands: ["release"], write: "custom", requires: "one line of at most 400 characters" },
  { flag: "rationale", key: null, commands: ["release"], write: "custom", requires: "one line of at most 400 characters" },
  { flag: "exit", key: null, commands: ["release"], write: "custom", requires: "one line of at most 400 characters (the runnable exit check)" },
  { flag: "order", key: null, commands: ["release"], write: "custom", requires: "a non-negative integer" },
  { flag: "size", key: null, commands: ["release"], write: "custom", requires: "major|minor|patch" },
  { flag: "text", key: null, commands: ["release"], write: "custom", requires: "one line of at most 200 characters" },
  { flag: "next", key: null, commands: ["release"], write: "custom", requires: "one line of at most 200 characters" },
  { flag: "clear-here", key: null, commands: ["release"], write: "custom", valueless: true },
  // release-planning-taxonomy (spec release-planning). A release names ONE primary initiative OR declares it serves none; each replaces the
  // other and `--clear-initiative` removes either. The valueless `--clear-<thing>` spelling is design D5's: `--clear <field>` names a closed
  // list (theme, rationale, exit, order, size, target) and these are not on it. `--split-reason` is the 80/20 override as a recorded
  // reason, never a switch. The release's goal is its `theme`: there is no `--goal`.
  { flag: "maintenance", key: null, commands: ["release"], write: "custom", valueless: true },
  { flag: "clear-initiative", key: null, commands: ["release"], write: "custom", valueless: true },
  { flag: "split-reason", key: null, commands: ["release"], write: "custom", requires: "one line of at most 400 characters (why this release departs from 80/20)" },
  { flag: "clear-split-reason", key: null, commands: ["release"], write: "custom", valueless: true },
  { flag: "deliver", key: null, commands: ["release"], write: "custom", valueless: true },
  { flag: "undeliver", key: null, commands: ["release"], write: "custom", valueless: true },
  // THE EPIC LAYER OF THE EXECUTION PROFILE (execution-profile-layered-settings D3/D4). Three fields,
  // each NULLABLE: with no epic-level value the field falls through to the epic's lane, then the
  // project (`profile --epic <id>` names the layer). `add-epic` and `add-many` now accept them too,
  // so an epic can be created with its own review, model or verbosity; before, `--review-mode`
  // was `update-epic` only.
  //
  // `--review-mode` USED TO BE ESCALATE-ONLY: `update-epic` refused a value below the repo dial, and
  // read time took the max. That guard is gone by decision — a thorough project needs a standard
  // non-critical component — and VISIBILITY replaces it: `profile --epic`/`rules --epic` name the
  // source layer and the value a lowering overrides, and the activity log records the change. So
  // there is no guard left for a clear to slip past.
  //
  // `--model` is REPEATABLE (`--model implement=sonnet:medium --model test=haiku`), parsed by the one
  // shared parser in execution-profile.mjs, and `--clear model` empties every role while
  // `--clear-model <role>` (below) removes one.
  { flag: "review-mode", key: "reviewMode", commands: ["add-epic", "add-many", "update-epic"], nullable: true,
    placeholder: "off|standard|thorough",
    clearNote: "this epic stops carrying its own review value and falls back to its lane's, then the project's (`set-profile`, `set-review-mode`) — which may be HIGHER or LOWER than the value it held. the `profile` verb with --epic shows where it now comes from. Re-set it with --review-mode <mode>" },
  { flag: "verbosity", key: "verbosity", commands: ["add-epic", "add-many", "update-epic"], nullable: true,
    placeholder: "quiet|verbose",
    clearNote: "this epic stops carrying its own verbosity and falls back to its lane's, then the project's — the `profile` verb with --epic shows where it now comes from. Re-set it with --verbosity <level>" },
  { flag: "model", key: "model", commands: ["add-epic", "add-many", "update-epic"], repeats: true, nullable: true,
    placeholder: "role=model[:effort]",
    clearNote: "this epic stops carrying its own model for EVERY role and each falls back to its lane's, then the project's, then its built-in default — the `profile` verb with --epic shows where each now comes from. To drop one role only, use --clear-model <role>. Re-set with --model <role>=<model>[:<effort>]" },
  // The one-role inverse of `--model`. `key` is null: the write lands inside `epic.model`, so the
  // command owns it, exactly as `--wont-do` owns its write into a story.
  { flag: "clear-model", key: null, commands: ["update-epic"], repeats: true, write: "custom",
    requires: `a job role (${KNOWN_JOB_ROLES.join("|")})`, placeholder: KNOWN_JOB_ROLES.join("|") },
  // Stories, and the ONE registry edit that makes a plan land with its milestones (#95).
  // `add-epic` and `add-many` join `update-epic` here rather than growing a second literal:
  // `epicFlagsFor("add-epic")` builds add-epic's allowlist and `epicBatchKeys()` builds
  // add-many's accepted batch keys from this same row, so declaring the row is the whole edit.
  // Measured cause of the gap it closes: an epic's milestones could only be added one
  // `update-epic` call at a time AFTER registration, which is why 91.7% of epics in the audited
  // 108-epic repo had none at all — decomposition was a chore rather than part of registration.
  //
  // `repeats: true` is what makes `--add-story A --add-story B` in one invocation land BOTH.
  // It reaches parseFlags through repeatableFlagNames()'s union, so no parser edit is needed —
  // but it also changes `--add-story`'s parsed shape from a string to an array on the
  // pre-existing `update-epic` path, which is why both writers read it through one helper.
  { flag: "add-story", key: "stories", commands: ["add-epic", "update-epic", "add-many"], repeats: true, write: "append",
    requires: "a non-empty title",
    setOnly: "a story ENDS by carrying `--wont-do \"<reason>\"`, and the row survives — deleting it destroys the record that the work was ever projected, which is the history an archived epic's reader needs" },
  // `placeholder` states the index base where `--help` is read (gh#176): `stories[]` in state.json is a
  // 0-indexed array, `--story` is 1-indexed, and reading positions off the file is the trap.
  { flag: "story", key: null, commands: ["update-epic"], write: "custom",
    placeholder: "n, 1-indexed (NOT the 0-indexed stories[] position in state.json)" },
  { flag: "done", key: null, commands: ["update-epic"], write: "custom", valueless: true },
  // The story-level TERMINAL DISPOSITION. `--story <n> --wont-do "<reason>"` keeps the row and
  // records why it will never be done, which is the only honest key to the archive gate's
  // pre-existing handoff refusal for work that was DROPPED rather than carried anywhere. It is
  // a control flag paired with `--story`, so its `key` is null exactly as `--done`'s is; the
  // write lands inside `stories[n-1].disposition`, not on a top-level epic key.
  { flag: "wont-do", key: null, commands: ["update-epic"], write: "custom", requires: "a reason" },
  // ─────────── #84: the advisory claim's control flags ───────────
  //
  // `claim`/`unclaim` write an epic (`epic.claim`), so they belong in the registry every
  // epic-writing command shares rather than carrying two literal lists of their own — the
  // second-literal defect #149 reports. `key` is null on all four: the write lands nested under
  // `epic.claim`, never on a top-level epic key, so the verb owns it.
  //
  // NOTE the verb is `unclaim`, NOT `release`: #84 suggests `conductor release <epic-id>` and
  // that name is already this engine's version-release verb. One verb carrying two unrelated
  // meanings is how a `release --defer` would come to mean both "cut from a release" and "hand
  // the claim back".
  // epic-session-attribution: `--session` is declared for EVERY epic-writing verb, DERIVED from the effects
  // registry's `epicWriting` marker (never typed here), so a verb added with the marker accepts it with no
  // second edit. `claim` and `unclaim` are in that set. A hook verb is not: it never validates or stamps
  // an identity (verb-effects.mjs).
  { flag: "session", key: null,
    commands: Object.entries(VERB_EFFECTS).filter(([, v]) => v.epicWriting === true).map(([verb]) => verb),
    write: "custom",
    requires: "a session name — set PM_SESSION or pass --session <name>",
    placeholder: "a session name" },
  { flag: "ttl", key: null, commands: ["claim"], write: "custom",
    requires: "a positive number of minutes" },
  // `--steal` is deliberately NOT `--force`. saveState() reads `--force` GLOBALLY off argv to
  // bypass the revision guard (state.mjs), so a claim verb spelled `--force` would silently
  // disable optimistic concurrency on the very write it is coordinating — the enforcement half
  // (#83) defeated as a side effect of the cooperative half (#84).
  { flag: "steal", key: null, commands: ["claim", "unclaim"], write: "custom", valueless: true },
  // The REPO-level quiescence marker rather than an epic's claim. Valueless: its presence is
  // the whole argument.
  { flag: "repo", key: null, commands: ["claim", "unclaim"], write: "custom", valueless: true },
  // ─────────── gh#181: the ENGINE-WRITTEN timekeeping pair ───────────
  //
  // Neither is typeable — see `engineWritten` in the header — and they are declared here for the
  // one operation a caller DOES have on them: clearing. The population is state.mjs's own
  // TIMEKEEPING_FIELDS, and the requirement that each of them declare its clearability is
  // enforced against that export rather than against a list typed into a test.
  //
  // THE TWO ARE NOT THE SAME CASE, which is the whole reason one is nullable and the other is
  // not. `createdAt` is agent-recoverable rather than engine-derived, and ABSENCE is a
  // meaningful value in its own right — the schema already reads absence as UNKNOWN and never as
  // today — so returning it to absent is a coherent operation. `touchedAt` is stamped by the
  // next write that changes the record, so clearing it would be undone immediately and answers
  // no question anyone can ask.
  //
  // Clearing `createdAt` is the CORRECTION PATH, and it keeps `recover-created-at`'s
  // never-overwrite rule intact rather than weakening it: the recovery skips a date that is
  // present, so clear-then-recover re-derives the date from history instead of letting a caller
  // assert one. That is also why there is no setting form — a registration date asserted by the
  // party whose record it is would be provenance nobody evidenced.
  { flag: "created-at", key: "createdAt", commands: ["update-epic"], engineWritten: true, nullable: true,
    clearNote: "the registration date returns to ABSENT, which the schema reads as UNKNOWN — not as today. " +
      "`recover-created-at` will attempt it again from this checkout's git history on its next run, which is " +
      "what makes clear-then-recover the correction path for a date the recovery got wrong (a reused id, a " +
      "wholesale state.json rewrite, a filter-branch or subtree split). Nothing else derives from it" },
  // decision-cost-log: `epic.decisions` is written ONLY by `record-decision` (append, and the withdrawal mark).
  { flag: "decisions", key: "decisions", commands: ["update-epic"], engineWritten: true,
    setOnly: "a RECORD of what was decided, with the work window that reached it — a correction is a withdrawal (record-decision's " +
      "--withdraw, which marks the decision withdrawn and keeps it) plus a new entry, and a bulk clear would erase the record a withdrawal exists to keep" },
  // epic-session-attribution: `epic.sessions` is the ENGINE's trail of which named sessions wrote the record
  // (stampTouched in store.mjs). Not typeable, and set-only for the reason below.
  { flag: "sessions", key: "sessions", commands: ["update-epic"], engineWritten: true,
    setOnly: "an APPEND-ONLY history of which named sessions changed this record, stamped by the engine in the " +
      "save that changed it — removing an entry would edit history rather than clear a value, and a mistyped " +
      "identity is a true record of what was typed (an epic removed with remove-epic takes its trail along)" },
  { flag: "touched-at", key: "touchedAt", commands: ["update-epic"], engineWritten: true,
    setOnly: "the engine stamps it on every write that changes the record (stampTouched in state.mjs), so " +
      "clearing it would be undone by the next real write — it answers no question a reader can ask, and an " +
      "absence that reappears on its own is not a legal state anyone chose" },
];

/** The log families `purge-logs` can select. HERE rather than in purge-logs.mjs because
 *  `VERB_FLAGS`' `--kind` row names them in its refusal, and constants.mjs must not import a
 *  verb module to say what a flag accepts. purge-logs.mjs imports it back. */
export const PURGE_KINDS = ["activity", "conflicts", "detours", "all"];

// ─────────────────────── the flag surface of every OTHER verb ───────────────────────
//
// #152. `valueBearingFlagsFor()` returned `[]` for any command EPIC_FLAGS does not name, so
// #149's rule silently no-op'd on a dozen verbs — and TWO of them (`triage --limit`,
// `verify-specs --root`) had each invented the same answer BY HAND, independently. That is the
// tell the rule was bound to a LIST rather than to the function it governs; see
// docs/lessons/bind-rules-to-functions-not-enumerations.md. `set-autonomy --level` was the
// sharpest instance: valueless, it wrote an autonomy block and exited 0 with the level absent,
// on the verb whose entire purpose is recording how much trust an epic has been granted.
//
// WHY A SIBLING TABLE AND NOT A RENAME. #152 weighs two shapes: rename `EPIC_FLAGS` to `FLAGS`
// and scope its rows, or declare per-verb next to each verb with a shared checker. This is the
// first shape WITHOUT the rename. `EPIC_FLAGS`' name is load-bearing in each of its remaining
// projections — `epicFlagsFor()` builds add-epic/update-epic/release/record-gate-review's
// ALLOWLISTS, `epicBatchKeys()` builds add-many's accepted batch KEYS, and `epicFlagCommands()`
// feeds conductor-30's epic sweep — and `changelog --since` is not an epic flag under any of
// them. (`repeatableEpicFlags()` was the fourth; `repeatableFlagNames()` supersedes it, because
// parseFlags' repeatable set is global across subcommands and so cannot be an epic-only
// projection.) Per-verb declarations were rejected for the opposite reason: the
// surface list must be derivable MECHANICALLY in one place (see conductor-31), and a declaration
// living next to each verb makes the derivation walk a dozen modules to find what it is missing.
//
// THE BOUNDARY, stated so a later capability does not have to guess: a flag belongs in
// `EPIC_FLAGS` when the command WRITES AN EPIC RECORD — the criterion, not the list, because
// #84 landed `claim`/`unclaim` (they write `epic.claim`) into that registry while this comment
// still named six commands, and the list was false the moment the two branches met. Read the
// criterion; `epicFlagCommands()` will always tell you the current membership. Everything else
// goes in `VERB_FLAGS`. Both tables carry the SAME row shape and `valueBearingFlagsFor()`
// reads their union, so the split is invisible to the rule — it decides which projections see a
// row, never whether the guard applies. Where the two tables need the same WORDS, they share a
// constant (`REASON_REQUIRES`) rather than a row.
//
// Rows are SCOPED, and `--remove` is why that matters: it is a value-bearing match string on
// `set-lane-routing` and a boolean on `set-tracker`. One global row for the spelling would have
// to pick one reading, and either choice is wrong on one of the two verbs.
//
// `--force` IS declared (every-verb-refuses-what-it-does-not-read D5), as ONE row marked
// `argvLevel: true` at the end of this table: it belongs to the guarded state write (saveState()
// reads it straight off `process.argv`), not to any verb's parser, and it is accepted on exactly the
// verbs VERB_EFFECTS declares `mutates` — derived, never listed. Before this it was declared nowhere,
// so the allowlists on add-epic, update-epic and claim refused the documented escape hatch outright.
// A row rather than a separate "argv-level flags" list, because epic-annotation forbids a second,
// parallel allowlist for a subset of flags. Checks written for per-verb PARSER flags filter
// `argvLevel` rows out. `--help`/`-h` stay undeclared: they are decided before any flag is classified.
// `--platform` IS declared, on the verbs that read it or are passed it, because a valueless one
// silently fell back to the recorded platform while looking answered.
export const VERB_FLAGS = [
  // sync (#167). `--only` repeats and limits REGISTRATION to the named ids; `--dry-run` writes nothing.
  { flag: "only", commands: ["sync"], repeats: true, requires: "a change, plan or archived-change id" },
  { flag: "dry-run", commands: ["sync"], valueless: true },
  { flag: "from", commands: ["add-many"], requires: "a path, or `-` to read the batch from stdin" },
  { flag: "cascade", commands: ["remove-epic"], valueless: true },
  { flag: "mode", commands: ["set-review-mode"], placeholder: "off|standard|thorough" },
  // set-profile / profile (execution-profile-layered-settings D4). `--review`, `--model`,
  // `--verbosity` here are the PROJECT/LANE-layer writers; the same names are EPIC_FLAGS rows for
  // add-epic/add-many/update-epic. `--model` and `--unset` repeat. `--lane` is also add-epic's
  // (an epic's own lane) but the rows are scoped per command, so neither reads the other.
  { flag: "lane", commands: ["set-profile", "profile", "set-spend-guard", "list"], placeholder: "openspec|superpowers|claude-code|decision|external" },
  { flag: "review", commands: ["set-profile"], placeholder: "off|standard|thorough" },
  { flag: "model", commands: ["set-profile"], repeats: true, placeholder: "role=model[:effort]" },
  { flag: "verbosity", commands: ["set-profile"], placeholder: "quiet|verbose" },
  { flag: "unset", commands: ["set-profile"], repeats: true, placeholder: "review|verbosity|model|model:role" },
  { flag: "epic", commands: ["profile", "set-spend-guard"], requires: "an epic id" },
  // set-autonomy — #152's sharpest instance.
  { flag: "level", commands: ["set-autonomy"], placeholder: "off|autonomous" },
  { flag: "preauthorize", commands: ["set-autonomy"], repeats: true },
  { flag: "context", commands: ["set-autonomy"], repeats: true },
  { flag: "notify", commands: ["set-autonomy"], repeats: true },
  // THE INVERSE `--preauthorize` NEVER SHIPPED (operations-ship-their-inverses). TWO flags and not
  // one colon-packed value, and that is forced rather than stylistic: `--preauthorize` splits on the
  // FIRST colon, so packing the revocation's reason after a colon would have to guess where the
  // action ends between two free-text halves — the guess `--declined-deferral` already refuses to
  // make. Not `repeats`, so the reason is unambiguously paired with the grant it takes back.
  { flag: "revoke", commands: ["set-autonomy"], placeholder: "<action>|category:<name>" },
  { flag: "revoke-reason", commands: ["set-autonomy"], requires: REASON_REQUIRES },
  // set-lane-routing. A valueless `--add`/`--remove` arrived as `[true]` and was skipped, or
  // matched against the literal string "true" — a rule that silently removed nothing.
  { flag: "add", commands: ["set-lane-routing"], repeats: true, requires: "a \"<match>:<lane>\" value" },
  { flag: "remove", commands: ["set-lane-routing"], repeats: true,
    requires: "the <match> of the override to remove" },
  // VALUELESS here, and value-bearing + REPEATABLE on `update-epic` (EPIC_FLAGS above).
  // `repeatableFlagNames()` is a GLOBAL union across subcommands, so parseFlags now hands this
  // verb `{ clear: [true] }` where it used to hand it `{ clear: true }`. `lane-routing.mjs` asks
  // `if (f.clear)` and an array is truthy, so the behaviour is unchanged — but the survival is
  // INCIDENTAL, not designed: tightening that test to `f.clear === true` would silently stop
  // clearing the overrides. conductor-08's "--clear empties the overrides list" is the guard.
  { flag: "clear", commands: ["set-lane-routing"], valueless: true },
  // set-tracker. `--remove` here is the BOOLEAN "delete this secondary", not a match string.
  { flag: "role", commands: ["set-tracker"] },
  { flag: "system", commands: ["set-tracker"] },
  { flag: "repo", commands: ["set-tracker"] },
  { flag: "project", commands: ["set-tracker"] },
  { flag: "instance", commands: ["set-tracker"] },
  { flag: "mechanism", commands: ["set-tracker"] },
  { flag: "direction", commands: ["set-tracker"], placeholder: "inward|outward|both" },
  { flag: "intent", commands: ["set-tracker"], repeats: true },
  { flag: "remove", commands: ["set-tracker"], valueless: true },
  // suggest-lane's text as the VALUE of a declared flag. A title that begins with `-` or is shaped
  // like a flag (`--limit=5 ignored`) is classified as a flag even inside shell quotes when passed
  // positionally; `--ask=<text>` is one token whose value is never reclassified, so the emitted
  // lane-routing step routes any item title (emitted-commands-run-as-written, Decision 3).
  { flag: "ask", commands: ["suggest-lane", "triage"], requires: "the text to route" },
  // record-reconcile and record-tracker-refresh. `--verdict` is spelled the same on four verbs
  // and means four different vocabularies, so it is four scoped rows and not one shared one;
  // what they agree on — that it takes a value — is what the row carries.
  { flag: "detour", commands: ["record-reconcile"] },
  // NO `placeholder`, deliberately. This ONE row serves two commands with DIFFERENT value
  // spaces — record-reconcile takes valid|invalidated, record-tracker-refresh takes
  // unchanged|material-change — and the registry has no way to say "these values, but only on
  // that command". A placeholder here would be right for one caller and a lie to the other,
  // which is worse than `<a value>`. Splitting the row, or giving `placeholder` a per-command
  // shape, is the real fix; neither is worth doing blind at the moment this was found.
  { flag: "verdict", commands: ["record-reconcile", "record-tracker-refresh"] },
  { flag: "amendments", commands: ["record-reconcile"] },
  // gates-bind-to-verified-evidence Decision 6: ONE amendment per occurrence, kept verbatim, so an
  // amendment whose own text carries a `;` is not split into several. Beside `--amendments` (the
  // reconciler's `;`-joined wire form), never instead of it; the two together are refused.
  { flag: "amendment", commands: ["record-reconcile"], repeats: true },
  { flag: "summary", commands: ["record-tracker-refresh"] },
  { flag: "external-updated-at", commands: ["record-tracker-refresh"] },
  { flag: "since", commands: ["changelog"] },
  { flag: "limit", commands: ["triage"], requires: "a positive integer" },
  { flag: "root", commands: ["verify-specs"] },
  { flag: "headers", commands: ["verify-specs"], valueless: true },
  { flag: "parent", commands: ["plan-hierarchy"] },
  // Found by the mechanical sweep this capability's test performs, and by nothing else: `render`
  // reads a flag from the middle of its own body, long after it has written PROJECT.md, so it is
  // the one declared flag NOT guarded by a requireFlagValues() call. Valueless, so there is
  // nothing for the guard to require — but declaring it is what keeps `render` out of
  // FLAGLESS_VERBS, where it would have been a false claim.
  { flag: "diff-summary", commands: ["render"], valueless: true },
  { flag: "epic", commands: ["rules"] },
  // rules-block-session-cost: print the ranked per-section sizes of the block instead of the block.
  { flag: "sections", commands: ["rules"], valueless: true },
  // `init` and the five HOOK verbs join the three that read it (every-verb-refuses-what-it-does-not-read
  // D6): hooks/hooks.json passes `--platform claude-code` to every hook, so declaring it anywhere
  // less than all of them would make the check refuse pm's own hook lines. Each validates it before
  // anything else — `init` before its first write, which is the ordering defect this closes.
  { flag: "platform", commands: ["rules", "write-rules", "rules-target", "init", "brief", "snapshot", "commit-nudge", "gate-guard", "lesson-advice"],
    placeholder: KNOWN_PLATFORMS.join("|") },
  // #151's detour-stack verbs. `--reason` shares REASON_REQUIRES with the epic registry's row
  // rather than restating the phrase: a deferral's reason is held to the same standard whichever
  // verb records it.
  { flag: "detour", commands: ["push-detour"] },
  // `retract-detour` (commit-nudge-reads-the-whole-move) joins the row: a retraction's reason is held
  // to the same standard, and push-detour's semantics are untouched.
  { flag: "reason", commands: ["push-detour", "drop-detour", "retract-detour"], requires: REASON_REQUIRES },
  // gh-239. `log-detour --sha` stamps the declaration on a named commit rather than HEAD (HEAD is the
  // PREVIOUS commit when the one being described was refused by a hook); `retract-detour --minimal` is
  // the inverse of `log-detour`, naming the declared row by its exact description.
  { flag: "sha", commands: ["log-detour"], requires: "a commit sha in this repository" },
  { flag: "minimal", commands: ["retract-detour"], requires: "the exact description of the MINIMAL row to retract" },
  // The reconcile decision is SAID, never defaulted — see pushDetour() in lib/detour-stack.mjs
  // for why, and KNOWN_STATUSES' neighbour `--no-deferrals` for the precedent.
  { flag: "reconcile", commands: ["push-detour"], valueless: true },
  { flag: "no-reconcile", commands: ["push-detour"], valueless: true },
  // ─────────── #84 / #111: the four verbs the two branches met without declaring ───────────
  //
  // `owners`, `activity` and `purge-logs` each parsed `process.argv` BY HAND — a third and
  // fourth independent reinvention of the rule after `triage --limit` and `verify-specs --root`,
  // written on a branch that could not see #152 because #152 did not exist on it yet. Declaring
  // the rows without converting the verbs would have asserted a refusal that does not happen,
  // which is why the guard refused the shortcut; the verbs now go through
  // `parseFlags` + `requireFlagValues` like every other one, and these rows are true.
  //
  // `set-activity-log` is in FLAGLESS_VERBS below, not here: its argument is the POSITIONAL
  // `on|off`, and a row would claim a flag surface it does not have.
  //
  // `--json` is one row across both readers because it means the same boolean on each — the
  // opposite case to `--remove`, which is two rows precisely because it does not.
  { flag: "json", commands: ["owners", "activity", "spend", "spend-guard", "list", "board", "overhead", "dev-log", "spend-analysis", "decisions"], valueless: true },
  // pm-overhead-baseline: compute the report over the named every-opt-in-on hypothetical, in memory, writing nothing.
  { flag: "all-features", commands: ["overhead"], valueless: true },
  // `list` (#204), the read-only epic listing. `--status` and `--lane` FILTER here where the epic
  // registry's rows SET, so they are scoped rows of their own (`--lane` joins the set-profile row above).
  { flag: "status", commands: ["list"], placeholder: KNOWN_STATUSES.join("|") },
  { flag: "linked-to", commands: ["list"], requires: "an epic id" },
  // `mission` (project-boards). `--reason` is the shared epic-flags row (it lists `mission`); the rest are scoped here.
  { flag: "statement", commands: ["mission"], requires: "one line of at most 300 characters" },
  { flag: "end", commands: ["mission", "initiative"], valueless: true },
  { flag: "milestone", commands: ["mission"], requires: "a release id" },
  { flag: "clear-milestone", commands: ["mission"], valueless: true },
  { flag: "add-criterion", commands: ["mission"], requires: "one line of at most 300 characters" },
  { flag: "remove-criterion", commands: ["mission"], requires: "a criterion id (cN)" },
  { flag: "check", commands: ["mission"], requires: "one line of at most 300 characters (how to check it)" },
  { flag: "needs-human", commands: ["mission"], valueless: true },
  { flag: "history", commands: ["mission", "initiative"], valueless: true },
  // `initiative` (release-planning-taxonomy). `--reason` is the shared row above and serves only `--end` and `--reopen` here; every
  // other operation carries its reason INLINE (`mN:<why>`, split at the first colon: design D5), so `--reason` never covers two records.
  { flag: "title", commands: ["initiative"], requires: "one line of at most 200 characters" },
  { flag: "capability", commands: ["initiative"], requires: "one line of at most 400 characters (the valuable capability it delivers)" },
  { flag: "source", commands: ["initiative"], requires: "one line of at most 300 characters (where it was derived from; UNGROUNDED is accepted)" },
  { flag: "off-mission-reason", commands: ["initiative"], requires: "one line of at most 300 characters" },
  { flag: "clear", commands: ["initiative"], repeats: true, requires: "the FLAG NAME of a field to unset: source or off-mission-reason", placeholder: "source|off-mission-reason" },
  { flag: "reopen", commands: ["initiative"], valueless: true },
  { flag: "outcome", commands: ["initiative"], placeholder: "delivered|abandoned|superseded" },
  { flag: "add-milestone", commands: ["initiative"], requires: "one line of at most 300 characters (an initiative milestone)" },
  { flag: "remove-milestone", commands: ["initiative"], repeats: true, requires: "\"mN:<why>\" (an initiative milestone id and the reason it is removed)", placeholder: "mN:<why>" },
  { flag: "reach-milestone", commands: ["initiative"], repeats: true, requires: "\"mN:<evidence>\" (an initiative milestone id and one line of evidence)", placeholder: "mN:<evidence>" },
  { flag: "add-non-goal", commands: ["mission", "initiative"], repeats: true, requires: "one line of at most 300 characters" },
  { flag: "remove-non-goal", commands: ["mission", "initiative"], repeats: true, requires: "\"nN:<why>\" (a non-goal id and the reason it is removed)", placeholder: "nN:<why>" },
  { flag: "unreach-milestone", commands: ["initiative"], repeats: true, requires: "\"mN:<why>\" (the human override of a reached mark)", placeholder: "mN:<why>" },
  // `set-project` (project-boards 8.3): the project name and key, each removed by `--unset`.
  { flag: "name", commands: ["set-project"], requires: "a project name of at most 60 characters" },
  { flag: "key", commands: ["set-project"], requires: "two or three uppercase letters, such as PM" },
  { flag: "unset", commands: ["set-project"], repeats: true, placeholder: "name|key" },
  // `board` (project-boards): the ended-epic window. The value is validated by the verb, which names "a positive
  // integer or all"; the row makes the flag declared and its valueless form a refusal.
  { flag: "archived", commands: ["board"], requires: "a positive integer or all" },
  // Scoped rather than folded into `changelog --since` / `rules --epic`: the spellings collide
  // and the vocabularies do not. `changelog --since` takes a VERSION, `activity --since` an
  // instant; `rules --epic` selects the epic a rules block is rendered for, `activity --epic`
  // filters a log. What they agree on — that a value is required — is all the row carries.
  { flag: "since", commands: ["activity", "spend", "dev-log", "record-decision"], requires: "an ISO-8601 timestamp" },
  { flag: "epic", commands: ["activity", "spend", "spend-analysis"], requires: "an epic id" },
  // decision-cost-log: `record-decision`'s own flags. `--since`, `--until` and `--reason` are the rows beside this
  // verb's neighbours (same meaning); `--alternative` repeats, one value per alternative considered.
  { flag: "what", commands: ["record-decision"], requires: "the decision, in words" },
  { flag: "why", commands: ["record-decision"], requires: "why it was decided" },
  { flag: "alternative", commands: ["record-decision"], repeats: true, requires: "an alternative that was considered" },
  { flag: "phase", commands: ["record-decision"], placeholder: "plan|build|review|docs|release" },
  { flag: "withdraw", commands: ["record-decision"], requires: "a decision number" },
  // token-spend-analysis-and-recommendations: `--release` scopes the analysis to the epics whose `release` is that id.
  { flag: "release", commands: ["spend-analysis"], requires: "a release id" },
  // purge-logs. Its own `--keep`/`--over`/`--older-than` checks stay and run AFTER this rule,
  // on the precedent `triage --limit` set: neither is subsumed, because a value that is present
  // and unparseable is a different mistake from a value that is absent.
  { flag: "kind", commands: ["purge-logs"], requires: `one of ${PURGE_KINDS.join("|")}` },
  { flag: "keep", commands: ["purge-logs"], requires: "a non-negative whole number" },
  { flag: "over", commands: ["purge-logs"], requires: "a size like 500K, 10M or 1G" },
  { flag: "older-than", commands: ["purge-logs"], requires: "a non-negative number of days" },
  { flag: "dry-run", commands: ["purge-logs"], valueless: true },
  { flag: "yes", commands: ["purge-logs", "spend", "dev-log"], valueless: true },
  // token-spend-tracking-per-epic's `spend`. `--json`, `--since`, `--epic` and `--yes` are the rows
  // above (same meaning on each verb); these five are its own. `--until` is the half-open upper bound
  // `--since` is the lower one of. `--clear` / `--rebuild` are the ledger's two inverses and refuse each
  // other; `--timeline` only qualifies `--clear`; `--no-ingest` reports from the ledger as it stands.
  { flag: "until", commands: ["spend", "dev-log", "record-decision"], requires: "an ISO-8601 timestamp" },
  { flag: "no-ingest", commands: ["spend", "spend-guard", "dev-log", "spend-analysis", "decisions"], valueless: true },
  // developer-session-log: `dev-log --session-id` names a Claude Code TRANSCRIPT session, never pm's own `--session` identity.
  { flag: "session-id", commands: ["dev-log"], requires: "a Claude Code transcript session id" },
  // spend-budget-and-stuck-loop-guard. `set-spend-guard`'s three limits and its `--unset` (repeatable, its own
  // placeholder: set-profile's `--unset` row lists different fields), then `override-spend-guard`'s four. Its
  // `--revoke` is VALUELESS here and value-bearing on `set-autonomy`; the rows are scoped per command.
  { flag: "max-failed-rounds", commands: ["set-spend-guard"], requires: "a positive whole number" },
  { flag: "tokens", commands: ["set-spend-guard"], requires: "a positive whole number" },
  { flag: "token-basis", commands: ["set-spend-guard"], placeholder: "total|work" },
  { flag: "warn-at", commands: ["set-spend-guard"], requires: "a whole number from 1 to 99" },
  { flag: "unset", commands: ["set-spend-guard"], repeats: true, placeholder: "max-failed-rounds|tokens|token-basis|warn-at|all" },
  { flag: "signal", commands: ["override-spend-guard"], placeholder: "rounds|tokens" },
  { flag: "escalated-to", commands: ["override-spend-guard"], placeholder: "user|fable|opus|sonnet|haiku" },
  { flag: "reason", commands: ["override-spend-guard", "record-decision", "mission", "initiative"], requires: REASON_REQUIRES },
  { flag: "revoke", commands: ["override-spend-guard"], valueless: true },
  { flag: "clear", commands: ["spend", "dev-log"], valueless: true },
  { flag: "rebuild", commands: ["spend"], valueless: true },
  { flag: "timeline", commands: ["spend"], valueless: true },
  // THE argv-level row (see the header above). On a mutating verb whose writes never reach the
  // guarded state write (`honcho-memory`, `purge-logs`) it is accepted and does nothing — the one
  // accepted-but-unread flag, stated rather than hidden: the alternative is a second, undeclared list
  // of which mutating verbs save state, derivable only by parsing call graphs.
  { flag: "force", valueless: true, argvLevel: true,
    commands: Object.keys(VERB_EFFECTS).filter(v => VERB_EFFECTS[v].effect === "mutates") },
];

/** The dispatched verbs that accept NO flags at all — positional arguments or none.
 *
 *  An EXPLICIT declaration and not an inferred remainder. conductor-31 asserts every verb
 *  conductor.mjs dispatches is claimed by exactly one of the two flag tables or by this list, so
 *  "this verb takes no flags" and "nobody got round to declaring this verb" cannot look the same
 *  — which is precisely how a dozen verbs came to sit outside #149's rule without anyone
 *  deciding they should. */
/** What a verb's POSITIONAL surface actually is, for the verbs where that surface is the whole
 *  point and the flag list alone would hide it. Keyed by verb; help prints it verbatim.
 *
 *  #159's complaint was "there is no way to answer whether the guard is on" — and the release that
 *  answered it left `set-gate-guard --help` saying "takes no flags. Positional arguments only, or
 *  none", never naming the read form it had just added. A verb whose surface is positional needs
 *  help that says what the positionals ARE. Additive: a verb absent from this map renders exactly
 *  as before.
 *
 *  RENAMED from `FLAGLESS_USAGE` in gh#178, because the name was the bug one level up: help
 *  consulted it ONLY in the "takes no flags" branch, so `release` — seven flags AND a positional
 *  read form — hit the same silence #159 reports, at the very verb whose read-back was the point
 *  of the change. A verb having flags says nothing about whether its positionals need explaining. */
export const POSITIONAL_USAGE = {
  "set-gate-guard": "set-gate-guard on|off   — set it\n  set-gate-guard          — READ it: the current value, what it enforces, and whether anything is blocked right now",
  release: "release <id> --intent \"<what this release is for>\" …   — create or amend one; also --target, --theme, --rationale, --exit, --order <n>, --size major|minor|patch, --member/--unmember, --defer/--undefer, --deliver/--undeliver. `--clear <field>` unsets theme, rationale, exit, order, size and target (intent has no clear)\n  release here <id> [--text \"<line>\"] [--next \"<line>\"]   — record WHERE THE PROJECT IS (the plan marker, a \"we are here\" and a \"next up\" line); release here --clear-here removes the marker and both lines. `here` is RESERVED as a release id\n  release show [<id>]                                    — READ it back: intent, target, DERIVED members, deferrals, the cross-spec verdict and any amendments (no id: every release, one line each). `show` is RESERVED as a release id",
};

/** every-verb-refuses-what-it-does-not-read — how many POSITIONAL arguments each dispatched verb
 *  reads, declared for EVERY verb the engine dispatches (the suite asserts set-equality with the
 *  dispatch table, so a verb added without a row fails by name).
 *
 *  Positionals were declared nowhere before this: each verb read `argv[0]`, `argv[3]`, a slice or a
 *  scan, and `parseFlags()` silently skipped every token it did not consume — so `add-epic --title
 *  My Title` stored `My` and exited 0. The pre-dispatch check in lib/argv-surface.mjs reads this
 *  table to refuse a token beyond a verb's MAXIMUM. The MINIMUM is declared but enforced by each verb
 *  itself, because several carry a purpose-built message for it (update-epic's #71 `--id`
 *  diagnosis, `claim --repo`'s alternative form) that a generic count would replace with a worse one.
 *
 *    min, max  — `max` may be `Infinity` for a verb that joins its positionals into one text.
 *    form      — the positional form help prints; non-empty even at arity 0 so help never guesses.
 *    idFirst   — the first positional is an EPIC id, so `--id <value>` given instead is diagnosed
 *                as the positional (#71's diagnosis, generalised). `release` and
 *                `record-cross-spec-review` take a RELEASE id and `honcho-memory` an action, so all
 *                three are false: the diagnosis's text says "epic id" and would be wrong there.
 *    freeText  — the positionals are free text, so a `--`-leading token that is NOT flag-shaped
 *                (`"--story <n> is 1-indexed"`) is a positional (gh-186's rule). On every other verb
 *                such a token is refused as an undeclared flag: that verb's own parser skips any
 *                `--`-leading token, so reading it as a positional would pass the check while the
 *                verb acted without it.
 *    byFirst   — `release` only: the one verb whose surface branches on a positional literal. The
 *                branch's `min`/`max` count ALL positionals, the keyword included.
 *
 *  Confirmed against each module with `rg -n "process\.argv|argv\[0\]|positionalArgs" scripts/lib`
 *  (task 1.1): the verbs absent from that sweep read no positional at all. */
const P0 = { min: 0, max: 0, form: "(no positional arguments)", idFirst: false, freeText: false };
const EPIC_ID = { min: 1, max: 1, form: "<id>", idFirst: true, freeText: false };
export const VERB_POSITIONALS = {
  init: P0, render: P0, brief: P0, snapshot: P0, "commit-nudge": P0, sync: P0,
  "add-epic": P0, "add-many": P0, "clear-active": P0, "set-tracker": P0, "set-lane-routing": P0,
  "set-review-mode": P0, "set-profile": P0, profile: P0, "gate-guard": P0, "lesson-advice": P0, "plan-hierarchy": P0, owners: P0,
  activity: P0, spend: P0, "purge-logs": P0, "verify-worktrees": P0, "verify-state": P0, "verify-specs": P0,
  integrity: P0, changesets: P0, "recover-created-at": P0, "unconsidered-outcomes": P0, upgrade: P0, list: P0, board: P0, overhead: P0,
  // `mission` takes the reserved read keyword `show` or nothing (every other argument is a flag).
  mission: { min: 0, max: 1, form: "[show]", idFirst: false, freeText: false }, "dev-log": P0, "spend-analysis": P0,
  // `initiative <id> …` writes, `initiative show [<id>]` reads; `show` is reserved. The first positional is an initiative id, not an epic id.
  initiative: {
    min: 1, max: 1, form: "<id>", idFirst: false, freeText: false,
    byFirst: { show: { min: 1, max: 2, form: "show [<id>]" } },
  },
  changelog: P0, rules: P0, "write-rules": P0, "rules-target": P0,
  "update-epic": EPIC_ID, "remove-epic": EPIC_ID, "set-active": EPIC_ID, "set-autonomy": EPIC_ID,
  "record-reconcile": EPIC_ID, "record-gate-review": EPIC_ID, "record-tracker-refresh": EPIC_ID,
  "push-detour": EPIC_ID,
  // REQUIRED, unlike `pop-detour`'s: the drop SELECTS a frame by the epic it pauses rather than
  // taking the top, so the positional is the selector and not an assertion about what the top is.
  "drop-detour": EPIC_ID,
  // One commit sha, never free text: the row it retracts is named by exactly one value.
  "retract-detour": { min: 1, max: 1, form: "<sha>", idFirst: false, freeText: false },
  "record-cross-spec-review": { min: 1, max: 1, form: "<releaseId>", idFirst: false, freeText: false },
  "set-activity-log": { min: 1, max: 1, form: "on|off", idFirst: false, freeText: false },
  "set-spend-tracking": { min: 1, max: 1, form: "on|off", idFirst: false, freeText: false },
  "set-dev-log": { min: 1, max: 1, form: "on|off", idFirst: false, freeText: false },
  // project-boards: the boards switch, the positional `on|off` again.
  "set-boards": { min: 1, max: 1, form: "on|off", idFirst: false, freeText: false },
  // project-boards 8.3: `set-project` reads flags only.
  "set-project": P0,
  "set-spend-guard": P0, "spend-guard": EPIC_ID, "override-spend-guard": EPIC_ID,
  // decision-cost-log: both take the epic the decisions belong to.
  "record-decision": EPIC_ID, decisions: EPIC_ID,
  // min 0 since `--ask=<text>` (emitted-commands-run-as-written): the verb refuses when neither the
  // flag nor a text is given, and refuses both at once.
  "suggest-lane": { min: 0, max: 1, form: "\"<free text>\"", idFirst: false, freeText: true },
  triage: { min: 0, max: 1, form: "\"<the ask, in its own words>\"", idFirst: false, freeText: true },
  "pop-detour": { min: 0, max: 1, form: "[<epicId>]", idFirst: true, freeText: false },
  "set-gate-guard": { min: 0, max: 1, form: "[on|off]", idFirst: false, freeText: false },
  claim: { min: 0, max: 1, form: "[<epicId>]", idFirst: true, freeText: false },
  unclaim: { min: 0, max: 1, form: "[<epicId>]", idFirst: true, freeText: false },
  "log-detour": { min: 1, max: Infinity, form: "\"<what you fixed>\"", idFirst: false, freeText: true },
  reorder: { min: 1, max: Infinity, form: "<id> <id> …", idFirst: true, freeText: false },
  "honcho-memory": { min: 3, max: Infinity, form: "<push|pop> <epicId> \"<reason>\"", idFirst: false, freeText: true },
  release: {
    min: 1, max: 1, form: "<id>", idFirst: false, freeText: false,
    byFirst: { show: { min: 1, max: 2, form: "show [<id>]" }, here: { min: 1, max: 2, form: "here [<id>]" } },
  },
};

export const FLAGLESS_VERBS = [
  "honcho-memory",
  // epic-session-attribution: `reorder`, `set-active`, `clear-active`, `upgrade`, `recover-created-at` and `pop-detour` are NOT
  // here any more. Each can change an epic, so each declares `--session` (the `session` row's commands are
  // derived from the effects registry's `epicWriting` marker), and a verb is claimed by exactly one declaration.
  "set-gate-guard",
  "verify-worktrees", "verify-state", "integrity", "changesets",
  // #111's toggle. Its argument is the POSITIONAL `on|off` — `set-activity-log --on` is refused
  // by the same check that refuses `set-activity-log maybe` — so it has no flag surface to
  // declare, and a VERB_FLAGS row for it would be a claim about a parser that does not exist.
  "set-activity-log",
  // token-spend-tracking-per-epic's switch: the POSITIONAL `on|off`, same shape as the toggle above.
  "set-spend-tracking",
  // developer-session-log's switch: the POSITIONAL `on|off` again.
  "set-dev-log",
  // project-boards' switch: the POSITIONAL `on|off` again.
  "set-boards",
  // The unconsidered-outcome walker's ASK. Its population is a PREDICATE over the whole record
  // — an engine stamp carrying `unknown` — so there is nothing to select; a `--status` or
  // `--lane` filter would let a caller narrow the very set the question is "show me all of".
  "unconsidered-outcomes",
];

// ─────────────────── #84: advisory claim TTLs ───────────────────
//
// TWO defaults, and the split is load-bearing rather than fussy. #84 suggests a `heartbeatAt`,
// and a heartbeat nothing beats is `claimedAt` wearing a costume: it would make the staleness
// threshold a lie in both directions — a live session reads stale after N minutes of honest
// work, and a crashed one reads live until N minutes after its last write. The only true
// auto-bump chokepoint is saveState(), which does not know WHICH epic is being written, so an
// epic-scoped heartbeat there is not cheap. A stated TTL is unambiguous, self-documenting, and
// needs no distributed heartbeat: re-claiming extends it.
//
// An EPIC claim spans the work — hours. A REPO marker spans one operation — minutes — and its
// failure mode is the expensive one: a crashed session holding the "do not write here" flag for
// two hours is exactly the false coordination signal #84 warns is worse than none.
export const CLAIM_DEFAULT_TTL_MINUTES = 120;
export const REPO_CLAIM_DEFAULT_TTL_MINUTES = 30;
// The ONE bound on a claim's lifetime, shared by the verbs that write a claim (claims.mjs ttlFrom)
// and the reader that judges one (claim-shape.mjs claimExpiry) — state-file-refuses-to-guess D5.
// A claim is "who owns this right now", renewed by re-claiming, so a week is generous; and a bound
// this far below the representable date range leaves no overflow arithmetic to reason about. On
// 0.43.0 `claim --ttl 1e12` wrote a claim whose expiry no reader could compute, and every later
// `owners`, `integrity` and other-session `claim` crashed with RangeError.
export const CLAIM_MAX_TTL_MINUTES = 10080;

// ─────────────────── #111: the activity log's two caps ───────────────────
//
// Both SIZE-based, deliberately, and the maintainer's ruling says why a day is not a unit of
// anything here: a quiet repo emits nothing for a week, an orchestrated fan-out emits more in an
// hour than a normal month, and a log that only rotates on a calendar boundary can grow past the
// point where an agent can read it at all — which defeats the reason for collecting it.
//
// SEGMENT: 128 KB, chosen against a stated constraint rather than by feel. A segment must be
// fully readable in ONE pass by an agent: 128 KB / 191 B per measured event ≈ 680 events ≈ 37k
// tokens, which leaves room for the actual task. Larger stops satisfying the constraint; smaller
// multiplies files for no gain. At the observed rate that is 1–2 segments per month for the
// busiest repo in the fleet.
export const ACTIVITY_SEGMENT_MAX_BYTES = 131_072;
// RETENTION: 1 GB total per project, oldest first. ≈ 5.5 million events ≈ centuries at pm's own
// measured rate — a backstop against pathology, not an operating point, which is the right
// posture for a cap. Stated plainly because it is easy to misread: the cap is PER PROJECT and
// this is intended to run in ~22 of them, so the worst case is 22 GB and the measured real case
// is a few megabytes in total.
export const ACTIVITY_RETENTION_MAX_BYTES = 1_073_741_824;

/** gh#182 — THE ONE ANSWER to "is this argv token a flag, or a value that merely starts with
 *  `--`?", shared by every scanner that walks argv: parseFlags() in add-epic.mjs, classify() in
 *  argv-surface.mjs (the pre-dispatch command-line check, which replaced requireKnownFlags()),
 *  positionalArgs() in claims.mjs, platformFlag() in platform.mjs. It lives HERE
 *  because platform.mjs is deliberately a LEAF (see its own comment: importing add-epic.mjs
 *  would close a circular loop around the rules writer) and constants.mjs is the one module all
 *  four already depend on. Four copies of this rule is exactly how the reported bug survived at
 *  one scanner after being fixed at another.
 *
 *  THE REPORTED FAILURE. `add-epic --title "--story <n> is 1-indexed but --help says only '<a
 *  value>'"` died with `unknown flag(s) --story <n> is …` — the parser took a VALUE for a flag
 *  NAME, the message pointed at the wrong thing, /pm:sync carried on, and the item was silently
 *  absent from the backlog. Issue titles beginning with a flag name are routine, and this
 *  repository's own CLAUDE.md specifies that add-epic line to be run verbatim.
 *
 *  WHY SHAPE, NOT THE REGISTRY. The obvious alternative — "the token after a known
 *  value-bearing flag is its value, whatever it looks like" — cannot be written here: parseFlags
 *  has no command, so it would need a GLOBAL value-bearing union, and `--clear` is VALUELESS in
 *  VERB_FLAGS (`set-lane-routing --clear`) while value-bearing and repeatable on `update-epic`.
 *  A global union must pick one answer for it and is wrong on one of the two verbs. Shape also
 *  keeps the typo catch: `--title --bogus` still reports `--bogus` as an unknown flag rather
 *  than storing it as a title.
 *
 *  THE COST, stated: a value that is itself flag-SHAPED (`--no-deferrals`, no spaces, all
 *  lowercase) is not rescued by the value position. `--flag=value` is the escape for it, which
 *  is why the `=` form is the first of the two rules and not the second.
 *
 *  A flag name that did not match this pattern would be silently eaten as the previous flag's
 *  value — a wrong measurement that looks correct downstream — so scripts/test/flag-parsing
 *  asserts every row in both tables matches it. All 78 do today. */
export const FLAG_TOKEN = /^--[a-z][a-z0-9-]*(?:=|$)/;
export const isFlagToken = (t) => typeof t === "string" && FLAG_TOKEN.test(t);

/* One escaper for every refusal that prints a user-supplied value — moved from update-epic.mjs to
 * archive-gate.mjs (gate-verdict-withdrawal 4.1), then here, because the pre-dispatch check
 * (argv-surface.mjs, a leaf) quotes caller tokens back as well. */
/** A control character — newline above all. A token carrying one is never echoed: a shell cannot
 *  reliably rebuild it on one line (command substitution strips a trailing newline), and an echoed
 *  newline would let a user-supplied value start a line of the refusal. C1 controls (NEL among them)
 *  and the Unicode LINE and PARAGRAPH SEPARATORs count: a reader that honours them (a JS `m` regex,
 *  a terminal, an editor) sees a new line there. */
export const CONTROL_CHARACTER = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;
/** Render every control character as a `\uXXXX` escape. JSON.stringify alone is not enough: it
 *  leaves C1 controls and U+2028/U+2029 raw. */
export const escapeControls = (s) => String(s).replace(new RegExp(CONTROL_CHARACTER.source, "g"),
  c => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
/** The characters JSON.stringify leaves raw that a reader counts as a line terminator or control:
 *  DEL, the C1 controls (NEL among them) and U+2028/U+2029. Built from code points so no raw one
 *  sits in this source file. */
const JSON_RAW_CONTROLS = new RegExp("[" + String.fromCharCode(0x7f) + "-" + String.fromCharCode(0x9f) +
  String.fromCharCode(0x2028) + String.fromCharCode(0x2029) + "]", "g");
/** A JSON document as printed text (user-text-never-forges-output, Gate 2 U2-M1): JSON.stringify(),
 *  then every character in JSON_RAW_CONTROLS written as its JSON escape (escapeControls' form, which
 *  is valid JSON). Such a character can only occur inside a string literal, so the result parses to
 *  exactly the same value — and no stored value puts a line start into a JSON verb's stdout for a
 *  reader that splits lines before it parses. Every stdout JSON document goes through this.
 *  JSON.stringify's own (value, replacer, space) signature (Gate 2 V-I1): a two-argument form read
 *  `jsonText(v, null, 2)` as a null spacing and silently dropped a verb's indentation. */
export const jsonText = (value, replacer, space) => JSON.stringify(value, replacer, space).replace(JSON_RAW_CONTROLS, escapeControls);
/** The CELL escaper for a PROJECT.md table (user-text-never-forges-output D1): escapeControls(),
 *  then every backslash doubled, then every `|` escaped. GitHub-flavored Markdown splits a row with a
 *  backslash escaping the one character after it, so the backslash MUST go first — a pipe-only
 *  escape turns `a\|b` into `a\\|b`, which splits at that pipe. NOT idempotent: render.mjs's
 *  tableRow() is its one caller, applying it exactly once per cell. */
export const escapeTableCell = (s) => escapeControls(s).replace(/\\/g, "\\\\").replace(/\|/g, "\\|");

/** The epic id format every writer enforces (`add-epic`, `add-many`) and `verify-specs` reads
 *  candidates by. ONE declaration: a second regex literal is a format that can drift from this one
 *  (emitted-commands-run-as-written; user-text-never-forges-output asserts none remains elsewhere). */
export const EPIC_ID_FORMAT = /^[a-z0-9][a-z0-9._-]*$/;

/** THE ONE VALIDATOR for a NEW epic id: `add-epic`, `add-many`, `sync`'s change and plan rungs, the
 *  archive backfill and pushEpic() — the one creation sink — all ask this, and none tests the format
 *  itself (sync-registers-ids-add-epic-refuses). It is EPIC_ID_FORMAT exactly.
 *
 *  0.45.0 (user-text-never-forges-output D4) gave sync and the backfill a WEAKER rule — only "no
 *  control character, no whitespace" — so they went on registering what add-epic refuses: a change
 *  directory `x|y` became an epic whose pipe splits PROJECT.md's Epics table, and `.hidden` one that
 *  no printed command names unquoted. Uppercase plan filenames were kept registering on purpose then;
 *  they are now skipped with a runnable `add-epic --id <lowercased>` instead, because two rules for
 *  one id is the drift this validator exists to end.
 *
 *  NEW ids only. A stored record is never re-validated: a legacy `MASTER-…` or `My Plan` epic still
 *  loads, renders (printedId() quotes it) and updates. */
export const STORABLE_EPIC_ID = (id) =>
  typeof id === "string" && EPIC_ID_FORMAT.test(id);

/** The stderr line `sync` prints, on EVERY run (quiet included), for an entry it skips because its name
 *  cannot be an epic id. `remedy`, when given, is a whole runnable command that registers the entry
 *  under a valid id — a plan whose lowercased stem passes the rule. */
export const unstorableSkipLine = (kind, name, remedy) =>
  `conductor: sync skipped ${kind} '${escapeControls(name)}' — its name is not a valid epic id ` +
  `(format ${EPIC_ID_FORMAT.source}: lowercase letters, digits, \`.\`, \`_\`, \`-\`); ` +
  (remedy ? `register it with ${remedy}, or rename it\n` : "rename it to register it\n");

/** POSIX single-quoting: the whole token arrives as ONE shell word, apostrophes included. Moved
 *  here from update-epic.mjs so the regression refusal's echo and printedId() share one quoter. */
export const shellQuote = (token) => `'${String(token).replace(/'/g, "'\\''")}'`;

/** THE single printing site for a stored epic id inside a printed command. An id matching
 *  EPIC_ID_FORMAT prints as it is; any other — a legacy `My Plan`, registered before ids were
 *  validated — is shell-quoted, so the command still passes it as ONE argument. No renderer
 *  interpolates `epic.id` into a command directly (emitted-instructions: "An epic id in a printed
 *  command is always one shell word"); user-text-never-forges-output hooks its control-character
 *  handling into this one function. */
export const printedId = (id, kind = "epic") => {
  // user-text-never-forges-output D4a: an id holding a CONTROL CHARACTER has no one-line remedy — an
  // escaped id names a different record, and a raw one breaks the line. So there is no printable
  // form to return: printedId() THROWS the no-remedy signal, and the command builder that called it
  // prints noRemedyMessage() IN PLACE OF the command (orNoRemedy()). A throw rather than a sentinel
  // value, deliberately: a caller not yet taught to handle it fails loudly instead of interpolating
  // `[object Object]` into a command nothing would notice. Only legacy records reach this branch —
  // every writer refuses such an id now.
  if (CONTROL_CHARACTER.test(String(id))) throw new NoRemedy(kind, id);
  return EPIC_ID_FORMAT.test(String(id)) ? String(id) : shellQuote(id);
};

/** The no-remedy signal printedId() throws for an id holding a control character. */
export class NoRemedy extends Error {
  constructor(kind, id) {
    super(`${kind} id holds a control character`);
    this.name = "NoRemedy";
    this.kind = kind;
    this.id = id;
  }
}

/** THE wording for a record no verb can rename (spec output-text-integrity): names the record kind
 *  and its escaped id, prints no command, and never directs a hand-edit of the state file. */
export const noRemedyMessage = (kind, id) => {
  const message = `${kind} '${escapeControls(id)}' holds a control character; no verb can rename it`;
  NO_REMEDY_TEXTS.add(message);
  return message;
};
/** Every no-remedy message this process has produced, so asCode() can tell one from a command by
 *  IDENTITY with what the engine emitted rather than by reading its wording. */
const NO_REMEDY_TEXTS = new Set();

/** A remedy builder's result as inline code — unless it is the no-remedy message, which is PROSE and
 *  must not read as a command to run (Gate 2 T-M4). Every caller that wraps a builder's result in
 *  backticks itself goes through this instead. */
export const asCode = (remedy) => (NO_REMEDY_TEXTS.has(remedy) ? remedy : `\`${remedy}\``);

/** Build a printed remedy, or — when an id inside it holds a control character — the no-remedy
 *  message in its place. Every printedId() caller builds through this (or is a builder that does). */
export function orNoRemedy(build) {
  try {
    return build();
  } catch (e) {
    if (e instanceof NoRemedy) return noRemedyMessage(e.kind, e.id);
    throw e;
  }
}

/** A caller-supplied value that is NOT an id (a session name, a workspace path) placed in a printed
 *  command: as it is when it holds no control character, else the placeholder the reader fills —
 *  the gate-integrity printed-invocation rule (design.md Context, re-derived at 5accfbe). */
export const commandValue = (value, placeholder) =>
  (CONTROL_CHARACTER.test(String(value)) ? placeholder : String(value));

/** gh#182's third rule, as ONE string: "this looks like a flag but arrived where a value was
 *  expected" names the flag being filled, quotes the token, and shows the `=` form that says it
 *  unambiguously. Shared by valuelessFlagError() (add-epic.mjs) and the pre-dispatch command-line
 *  check (argv-surface.mjs, which refuses a `--help` in a value position with it), so the #187
 *  refusal cannot come to read differently depending on which layer caught it. */
export const flagInValuePositionMessage = (flag, requires, token) =>
  `conductor: --${flag} requires ${requires} — '${escapeControls(token)}' arrived where that value ` +
  `belonged and was read as a flag, not as the value. If it IS the value, write ` +
  `--${flag}=${escapeControls(token)}`;

/** Split a token that occupies a FLAG position into `[name, inlineValue]`, where `inlineValue`
 *  is `undefined` for the `--name` form and the text after the FIRST `=` for `--name=value`.
 *  First `=` only, so a value may contain one (`--title=a=b=c` is the title `a=b=c`). */
export function splitFlagToken(token) {
  const body = token.slice(2);
  const eq = body.indexOf("=");
  return eq === -1 ? [body, undefined] : [body.slice(0, eq), body.slice(eq + 1)];
}

/** The flags `command` accepts, as bare names. The projection an allowlist is built from —
 *  never a second literal. */
export const epicFlagsFor = (command) =>
  EPIC_FLAGS.filter(f => f.commands.includes(command) && !f.engineWritten).map(f => f.flag);

/** The rows a CLEARING form could reach on `command`: it accepts them, they write a top-level
 *  epic state key, and they carry a value of their own.
 *
 *  THE POPULATION the nullability requirement is about, derived rather than listed. The three
 *  conditions each rule out a row for which "unset this field" is not expressible at all:
 *  a row the command does not accept, a `key: null` control flag (the command owns the write and
 *  there is no field to unset), and a `valueless` row — `--clear-links` and `--no-deferrals` are
 *  themselves ACTIONS, not fields holding a value.
 *
 *  Two EPIC_FLAGS rows sit outside every command this returns for, deliberately: `--id`
 *  (add-epic/add-many only — an epic's identity is not a field it can lose) and `--member`
 *  (`release` only, and the membership pointer's inverse is `release --defer`, which records
 *  the exclusion's reason rather than dropping the pointer). */
export const settableEpicFlags = (command) =>
  EPIC_FLAGS.filter(f => f.commands.includes(command) && f.key && !f.valueless && !f.engineWritten);

/** The rows `command` accepts whose ABSENCE is a declared-legal state — the accepted set of
 *  `update-epic --clear <flag>`, and the enumeration its refusal prints.
 *
 *  Read at every use rather than snapshotted: the clearing surface and the test asserting that
 *  surface is complete both derive from here, so a row that gains `nullable: true` without a
 *  clearing path fails the suite instead of shipping silently. */
export const nullableEpicFlags = (command) =>
  EPIC_FLAGS.filter(f => f.commands.includes(command) && f.nullable === true);

/** EVERY flag `command` accepts, from BOTH tables. The union projection an ALLOWLIST is built
 *  from — the "is this flag known here at all" question, as distinct from `valueBearingFlagsFor`'s
 *  "does it need a value".
 *
 *  `epicFlagsFor()` answered this for the epic-write surfaces and `[]` for every other verb, so
 *  the verbs outside that registry that wanted an allowlist typed one out — `purge-logs`' KNOWN
 *  list was six flag names beside a table that could declare them. That is #152's shape one
 *  question over: a rule bound to a LIST rather than to the function it governs. Reading the
 *  union here means a verb's allowlist follows its rows whichever table they sit in, so moving a
 *  row between the two tables can never silently narrow what a verb accepts.
 *
 *  Note this deliberately does NOT filter on `valueless`: an allowlist must recognise
 *  `--dry-run` as known, and the value rule is a separate projection precisely so neither
 *  question can be answered with the other one's list. */
export const flagsFor = (command) =>
  [...new Set([...EPIC_FLAGS, ...VERB_FLAGS]
    .filter(f => f.commands.includes(command) && !f.engineWritten)
    .map(f => f.flag))];

/** EVERY repeatable flag either table declares. parseFlags()'s repeatable set is GLOBAL across
 *  subcommands, so this is the one honest projection for it: a flag repeatable on any verb is
 *  repeatable at the parser. It replaces the hand-written REPEATABLE_NON_EPIC_FLAGS list
 *  add-epic.mjs used to carry — six flag names typed out beside a registry that could declare
 *  them, which is the same enumeration #152 is about wearing a smaller costume. */
export const repeatableFlagNames = () =>
  [...new Set([...EPIC_FLAGS, ...VERB_FLAGS].filter(f => f.repeats && !f.engineWritten)
    .map(f => f.flag))];

/** Every command any EPIC_FLAGS row names. Derived, never listed: the #149 guard has to be
 *  applied at EVERY write surface, and a surface enumerated by hand is the surface nobody
 *  remembers — `add-many` in the issue's own words, and `record-gate-review`, which checked no
 *  flag for a value at all and let a valueless `--reviewer` exit 0 with the field absent. */
export const epicFlagCommands = () => [...new Set(EPIC_FLAGS.flatMap(f => f.commands))];

/** The rows `command` accepts that REQUIRE a value, with the phrase each one's refusal ends in.
 *  The projection every write surface's guard reads — never a second literal, which is the
 *  defect #149 reports. */
// #152: the UNION of both tables, never EPIC_FLAGS alone. This function is where the rule was
// bound to a list — it answered `[]` for every command outside the epic registry, so
// requireFlagValues() ran and checked nothing on a dozen verbs. Reading the union here is the
// whole fix: every existing call site is covered without changing its code, and a verb declared
// in either table is covered from the moment its row lands.
export const valueBearingFlagsFor = (command) =>
  [...EPIC_FLAGS, ...VERB_FLAGS]
    .filter(f => f.commands.includes(command) && !f.valueless && !f.engineWritten)
    .map(f => ({ flag: f.flag, requires: f.requires || "a value" }));

/** The state keys an `add-many` batch entry may carry. Derived from the same declaration, so
 *  the bulk path cannot drift from the single-epic one. Note these are STATE keys, not flag
 *  names — a batch document is written in `externalId`, not `--external-id`. */
export const epicBatchKeys = () =>
  EPIC_FLAGS.filter(f => f.commands.includes("add-many") && f.key && !f.engineWritten).map(f => f.key);

/** The commands whose EPIC_FLAGS rows describe a JSON BATCH DOCUMENT rather than a CLI flag
 *  surface. A COMMAND-level declaration, deliberately — the same shape as `FLAGLESS_VERBS` and
 *  for the same reason: how a command ACCEPTS keys is a property of the command, not of each row,
 *  and an inferred remainder is how a dozen verbs came to sit outside #149's rule.
 *
 *  `add-many` is the whole set today. Its rows are here so `epicBatchKeys()` can derive the state
 *  keys a batch entry may carry; its parser (`scripts/lib/add-many.mjs`) reads exactly one flag,
 *  `--from`. It never refused anything else itself — `add-many --from b.json --zzz` created the batch
 *  (every-verb-refuses-what-it-does-not-read); the pre-dispatch command-line check
 *  (lib/argv-surface.mjs) now refuses every other flag, batch keys included, reading
 *  `cliFlagsFor()` below. So `flagsFor("add-many")` answering 15 is CORRECT for
 *  the allowlist question it exists to answer, and WRONG the moment help reuses it: help would
 *  advertise 14 flags the parser ignores. An authoritative wrong answer is worse than none, which
 *  is the whole reason #158 was filed. */
/** Where a reader goes for procedure and rationale, as distinct from what THIS engine accepts.
 *
 *  Constants because two surfaces emit them — `verbHelp()` and the rules block — and a URL typed
 *  twice is a URL that will one day disagree with itself.
 *
 *  `llms.txt` is the INDEX and its entries already carry `.md`, so no instruction to append one is
 *  needed. `llms-full.txt` also exists and is deliberately NOT here: it is ~367KB, which is a
 *  context bomb rather than a help channel. conductor-35 asserts it never appears in emitted
 *  output. */
export const DOCS_INDEX_URL = "https://pm-plugin.dev/llms.txt";
export const DOCS_MCP_URL = "https://pm-plugin.dev/mcp";

export const BATCH_KEY_COMMANDS = ["add-many"];

/** The flags `command` accepts AT ITS PARSER — the projection HELP reads.
 *
 *  Distinct from `flagsFor()` on purpose, and the distinction is the one #158's fix turns on.
 *  `flagsFor()` answers "which rows NAME this command", which is right for an allowlist: a batch
 *  key and a CLI flag must both be recognised as known. This answers "which of those can a caller
 *  actually type", which is the only honest thing to print in help.
 *
 *  For every command outside `BATCH_KEY_COMMANDS` the two are identical by construction, and
 *  conductor-35 asserts that on a sample — so this can never quietly narrow a normal verb's
 *  surface while looking like it only touched add-many. */
export const cliFlagsFor = (command) =>
  BATCH_KEY_COMMANDS.includes(command)
    ? [...new Set(VERB_FLAGS.filter(f => f.commands.includes(command)).map(f => f.flag))]
    : flagsFor(command);

/** Everything help needs about ONE flag on ONE command, read from the row itself: whether it
 *  takes a value, whether repeating it accumulates, and the phrase its own refusal ends in.
 *  Two sources, in order: `placeholder` when the row carries one, else `requires`, else
 *  `<a value>`. The ORDER is the fix for a real defect — see the note inside.
 *
 *  HONEST LIMIT, measured rather than asserted: of the 92 value-bearing (verb, flag) pairs across
 *  all 48 verbs, only 21 render anything more specific than `<a value>`. An earlier version of
 *  this comment claimed `requires` alone made a truthful signature possible "without adding a
 *  prose field to ~100 rows" — true about truthfulness, false about usefulness, and Gate 2
 *  measured it: every closed-enum flag the engine enforces named none of its legal values, so a
 *  reader wanting to know what `--outcome` accepts still had to open `scripts/lib/`, which is the
 *  thing #158 exists to stop. `placeholder` is where a closed enum names its values; the ten that
 *  have one are done, and the remaining `<a value>` rows are a known, visible gap rather than a
 *  claim that the surface is complete. */
export const flagSpecsFor = (command) => {
  const rows = [...EPIC_FLAGS, ...VERB_FLAGS].filter(f => f.commands.includes(command));
  const seen = new Map();
  for (const name of cliFlagsFor(command)) {
    const f = rows.find(r => r.flag === name);
    if (!f || seen.has(name)) continue;
    seen.set(name, {
      flag: name,
      valueless: f.valueless === true,
      repeats: f.repeats === true,
      argvLevel: f.argvLevel === true,
      // PLACEHOLDER first, `requires` only as a fallback. The two have different audiences and
      // conflating them shipped a real defect: `--link`'s `requires` ends "...say so with
      // --clear-links", which is correct in a REFUSAL and made `add-epic --help` advertise
      // `--clear-links` — a flag add-epic's parser refuses — falsifying help's own headline
      // invariant. `--session`'s nested itself the same way. `requires` stays the refusal tail
      // and is unchanged; `placeholder` is what a SIGNATURE needs, and it is also where a closed
      // enum names its legal values, which `requires` never did for --outcome, --status or --lane.
      requires: f.valueless === true ? null : (f.placeholder || f.requires || "a value"),
    });
  }
  return [...seen.values()];
};

export const KNOWN_AUTONOMY_LEVELS = ["off", "autonomous"];
// Default category taxonomy for the `--preauthorize "category:<name>:<reason>"` shorthand —
// see the `conductor` skill's "Epic-level autonomy" section for the matching heuristic each
// category expands to at decision-rule time. Additive-only convention: adding a category here
// is not a breaking change for existing preAuthorized entries.
export const KNOWN_PREAUTHORIZE_CATEGORIES = ["filesystem", "network", "schema", "external-api"];
export const KNOWN_REVIEW_MODES = ["off", "standard", "thorough"];
/** THE EXECUTION PROFILE'S CLOSED LISTS (execution-profile-layered-settings D1), one declaration each.
 *  Every verb that accepts or reports a profile field reads them from here. A model name means that
 *  family's latest release; `fable` is the top tier. `haiku` takes no effort. */
export const KNOWN_MODELS = ["fable", "opus", "sonnet", "haiku"];
export const KNOWN_EFFORTS = ["low", "medium", "high", "xhigh", "max", "ultracode"];
export const MODELS_WITHOUT_EFFORT = ["haiku"];
/** The model RANK, lowest first, declared once beside KNOWN_MODELS (spend-guard D7): the order the
 *  escalation target steps up in. `user` is above the top and is not a model. */
export const MODEL_RANK = Object.freeze(["haiku", "sonnet", "opus", "fable"]);
/** The spend ledger's PHASE vocabulary (token-spend-tracking-per-epic), declared once. It is a separate
 *  closed list from KNOWN_JOB_ROLES on purpose: a role says what an agent IS (it picks a model), a phase
 *  says where in an epic's life the tokens went. A "gate retry" is `phase=review` with `round>1`. */
export const KNOWN_SPEND_PHASES = ["plan", "build", "review", "docs", "release"];
export const KNOWN_VERBOSITY_LEVELS = ["quiet", "verbose"];
export const LANE_RANK = { openspec: 0, superpowers: 1, "claude-code": 2, decision: 3, external: 4 };
export const laneRank = (l) => (l in LANE_RANK ? LANE_RANK[l] : 9);

// Platform-neutral by design: this is the literal ANCHOR writeRules() detects/replaces the
// block by (existing.includes(RULES_BEGIN), and the regex built from it). It must stay a
// single invariant string across all platforms, so it deliberately does not reference any
// platform's command form -- that lives in the block body instead, via pmCmd().
export const RULES_BEGIN = "<!-- BEGIN pm-conductor rules (managed by pm — safe to delete this block) -->";
export const RULES_END = "<!-- END pm-conductor rules -->";

// DETECTION keys on this stable prefix, never on the full decorated RULES_BEGIN above.
//
// Learned the hard way: the parenthetical used to read "(managed by /pm:init …)" and changing
// it to the platform-neutral "(managed by pm …)" meant `existing.includes(RULES_BEGIN)` no
// longer matched a block written by any earlier version -- so writeRules() fell through to its
// APPEND branch and produced a SECOND rules block in every existing repo on the next upgrade.
// Verified live before the fix: 1 block in, 2 blocks out.
//
// Keying on the prefix makes the decoration free to change: an old block is found, replaced in
// place, and silently upgraded to the current wording. Never tighten this back to the full
// string, and never make it platform-dependent -- a per-platform anchor would mean a block
// written under one platform is invisible to another, reintroducing the same duplication.
export const RULES_BEGIN_PREFIX = "<!-- BEGIN pm-conductor rules";

// ─────────────────── tracker direction: TWO predicates, resolved once ───────────────────
//
// They live here because `constants.mjs` is the only module BOTH emitters already reach:
// `briefing.mjs` does not import from `rules.mjs` and must not start (the one-directional
// discipline the engine is built on). A helper placed anywhere only one of them can reach
// becomes two copies, and the coherence assertion between them then passes vacuously — which
// is exactly how this defect shipped: `rules.mjs` suppressed the outward section on a literal
// vendor test while `briefing.mjs` gated the outward drift line on a tracker merely EXISTING,
// so cfdude/pm received a brief demanding outward action for 29 epics under a rules block
// carrying no outward instructions at all (#109).
export const KNOWN_TRACKER_DIRECTIONS = ["inward", "outward", "both"];

/** A tracker's resolved direction, or null when there is no tracker.
 *
 *  The FALLBACK is load-bearing independently of any state migration, because `/pm:upgrade`
 *  lags the plugin update by design — a repo can run this engine for weeks before its state is
 *  stamped. So a tracker with no recorded `direction` resolves to the behavior its vendor
 *  produced before direction existed: `github-issues` was inward-only, everything else received
 *  the outward mirror and never an inward pull.
 *
 *  A SECONDARY entry resolves `inward` whatever its vendor: the secondary role is defined as
 *  pull-only (no outward creation is specified for it anywhere), and every secondary emits an
 *  inward section today regardless of system. */
export function directionOf(tracker) {
  if (!tracker || !tracker.system) return null;
  if (KNOWN_TRACKER_DIRECTIONS.includes(tracker.direction)) return tracker.direction;
  if (tracker.role === "secondary") return "inward";
  return tracker.system === "github-issues" ? "inward" : "outward";
}

/** Resolved value #1: does the outward mirror apply to this tracker? */
export const outwardApplies = (tracker) => {
  const d = directionOf(tracker);
  return d === "outward" || d === "both";
};

/** The identifying scope an inward "list open items in …" step needs, or null.
 *  `github-issues` names its scope as a `repo` and nothing else; any other system accepts a
 *  `repo` or a `projectKey`.
 *
 *  This is the SINGLE definition of "what this tracker names as its scope" — the emitter reads
 *  it rather than picking `repo`/`projectKey` out of the tracker itself, so there is exactly one
 *  answer to compare against `inwardProcedureEmittable`'s. Two readings of the same question is
 *  how a section comes to be emitted with a placeholder nothing filled in. */
export function trackerScope(tracker) {
  if (!tracker || !tracker.system) return null;
  // A SECONDARY is vendor-neutral about its scope, whatever its system: `set-tracker --role
  // secondary` accepts `--repo` OR `--project` for every vendor and refuses an entry carrying
  // neither. Reading only `repo` for a github-issues secondary therefore calls a REGISTERED
  // tracker scope-less — which is how `--role secondary --system github-issues --project ABC`
  // came to have its epic id emitted as `add-epic --id null-<issue-number>`, a command that
  // does not run as written. The github-issues repo-only rule below governs the PRIMARY slot
  // only, exactly as `tracker-sync` requires of the scope-lessness rule it feeds.
  if (tracker.role === "secondary") return tracker.repo || tracker.projectKey || null;
  if (tracker.system === "github-issues") return tracker.repo || null;
  return tracker.repo || tracker.projectKey || null;
}

/** Resolved value #2: is an inward procedure EMITTABLE for this tracker?
 *
 *  Direction and scope are separate tests and must stay separate. A `github-issues` primary with
 *  no `repo` emits neither section today, resolves `inward`, and under the plain rule "inward iff
 *  direction includes inward" would gain a section it never had — carrying a `list open items in
 *  <scope>` step with nothing to put in the placeholder, which is the unrunnable emitted command
 *  "every command pm emits must run as written" forbids. */
export const inwardProcedureEmittable = (tracker) => {
  const d = directionOf(tracker);
  return (d === "inward" || d === "both") && !!trackerScope(tracker);
};

/** Is an inward procedure emittable for a SECONDARY tracker?
 *
 *  Deliberately NOT `inwardProcedureEmittable`. Scope-lessness governs the primary slot only —
 *  `tracker-sync` says in as many words that the requirement "MUST NOT be generalized to them"
 *  — because a secondary is pinned inward by definition and registration already refuses one
 *  with neither `--repo` nor `--project`. Running a secondary through the primary's predicate
 *  generalized it anyway, and `trackerScope` reads `repo` and ignores `projectKey` for
 *  `github-issues`: a secondary registered as `--system github-issues --project ABC` had
 *  rules.mjs emitting its whole sync section while the completion-sync reminder, the brief's
 *  freshness line and `sync`'s own message all suppressed. Two emitters, same question,
 *  opposite answers.
 *
 *  The test is exactly the `continue` guard the secondary emitter loop in rules.mjs applies —
 *  `st && st.system`, i.e. "this is a registered secondary" — so the emitter and the predicate
 *  cannot answer differently. Adding a scope test here to close that gap would BE the
 *  generalization the spec forbids; the fix is for the predicate to follow the emitter. */
export const secondaryInwardProcedureEmittable = (st) => !!(st && st.system);

/** Does the REPO have an inward procedure anywhere — primary or any secondary? The completion-
 *  sync reminder, the brief's sync nudge and the brief's freshness line all key on this, so that
 *  none of them can instruct an action the repo has no emitted procedure for. */
export const anyInwardProcedureEmittable = (tracker, secondaryTrackers = []) =>
  inwardProcedureEmittable(tracker) ||
  (Array.isArray(secondaryTrackers) && secondaryTrackers.some(secondaryInwardProcedureEmittable));

/** The deterministic id PREFIX for an epic mirrored from an item in this tracker. The full id
 *  is `<prefix>-<item-number>`.
 *
 *  Derived from what identifies the item globally — the tracker's system and its scope — so the
 *  same external item yields the same epic id in every repo and every session. That is what lets
 *  a re-run of the emitted recipe be REFUSED as a duplicate instead of creating a second epic
 *  under a slug the agent invented from the title (two sessions hit exactly that the same
 *  afternoon). The scope is load-bearing, not decoration: without it, `#42` in two different
 *  repos derives one id and the second registration collides with the first — the very
 *  cross-tracker collision `externalUrl` dedup exists to avoid.
 *
 *  `github-issues` shortens to `gh`. That abbreviation is legibility only, and is NOT a claim of
 *  continuity with the ids already in this repository: because the scope is part of the prefix,
 *  issue #109 on `cfdude/pm` derives `gh-cfdude-pm-109`, while the epics mirrored here before
 *  this function existed are spelled `gh-109`. Nothing depends on the two agreeing — dedup keys
 *  on `externalUrl` (add-epic.mjs), which is identical under either spelling, so an old-form and
 *  a new-form registration of the same issue are still refused as one duplicate. */
export function mirroredEpicIdPrefix(tracker) {
  if (!tracker || !tracker.system) return null;
  const scope = trackerScope(tracker);
  if (!scope) return null;
  const slug = (v) => String(v).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const system = tracker.system === "github-issues" ? "gh" : slug(tracker.system);
  return `${system}-${slug(scope)}`;
}

/** True when this tracker's inward list step can be a literal `gh issue list --repo <repo>`
 *  invocation rather than the vendor-neutral "list open items in <system> (<scope>) with your own
 *  tooling" phrasing. Exported so an EMITTER never has to name a vendor to choose its phrasing —
 *  the suite's source scan fails any emitter that carries the `github-issues` literal itself,
 *  because a vendor literal in an emitter is how the direction rule came to be applied at one of
 *  two sites in the first place. */
/** Are this tracker's item keys bare numbers (`42`)? Only then can a registration recipe derive an
 *  epic id from `<issue-number>` directly; every other system's keys (`ABC-123`) are slugged into
 *  the id and recorded verbatim as the external id. Exported so an emitter never names a vendor. */
export const itemKeysAreNumbers = (tracker) => !!tracker && tracker.system === "github-issues";

/** A GitHub repository as `[HOST/]owner/name` — the form `gh issue list -R` accepts, the optional
 *  HOST being a GitHub Enterprise hostname (Gate 2 E-I2) — in the characters GitHub permits in those
 *  names. The shape is what makes a recorded repo safe to place in an emitted SHELL line:
 *  `a/b; touch pwned` is not one, and neither is anything holding a control character. `set-tracker`
 *  refuses a github-issues `--repo` failing it (except with `--role secondary --remove`, which writes
 *  nothing new); a value recorded before the rule still loads, emitters treat it as absent for
 *  building a shell command, and `integrity` names it (tracker-repo-not-a-github-repository). */
export const isGithubRepo = (value) =>
  typeof value === "string" &&
  /^(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+\/)?[A-Za-z0-9][A-Za-z0-9-]*\/[A-Za-z0-9._-]+$/.test(value);

export const usesGhIssueList = (tracker) =>
  !!tracker && tracker.system === "github-issues" && isGithubRepo(tracker.repo);

// ─────────────────────── gh#82 — is ROOT the repository the caller is in? ───────────────────────
//
// `ROOT` above prefers CLAUDE_PROJECT_DIR over the cwd, and everything the engine touches hangs
// off it: `.conductor/`, `state.json`, `PROJECT.md`, `CLAUDE.md`, `openspec/changes/`. When that
// variable is stale or points elsewhere, `add-epic` files into another repo's backlog and
// `write-rules` rewrites another repo's managed rules block — with no error and no line of output
// naming the repository that was written.
//
// The precedence is NOT changed here, deliberately. It is load-bearing: hooks and slash commands
// resolve the project through it, 0.28.0's self-hosting handoff resolves the checkout through it,
// and the maintainer's cross-repo orchestration targets a sibling conductor with it. Refusing
// would break a supported pattern; the defect is that a redirect is INDISTINGUISHABLE from a local
// run in the output, so the fix is to make it distinguishable. This guard only observes.
//
// A first-class `--project-dir` flag (the tracker's "better" suggestion) is deliberately NOT part
// of this. The reason that stood here — "the frozen `path.join(ROOT, …)` constants above are
// computed at module load, before any dispatcher could parse a flag" — was TRUE UNTIL 0.47.0 and
// is now FALSE: those constants are functions of a current root (`statePath(root)`, `projectMd(root)`
// …, see the file's head), so a flag parsed by the dispatcher could supply one. The flag is still
// not part of this defect, and the reason is now the narrower one: this guard only observes, and a
// flag is the issue's separate "(b) missing feature".

/** Is `ROOT` a DIFFERENT repository from the one the caller is standing in, or merely a different
 *  path to the same project?  Returns `{ target, cwd }` for the former, `null` otherwise.
 *
 *  Three conditions, and each rules out a case where warning would be a nuisance:
 *
 *  1. CLAUDE_PROJECT_DIR is set at all — with it unset, ROOT *is* the cwd and there is no
 *     redirect to report.
 *  2. It resolves to a different directory. Through `realpathSync`, never a string compare: on
 *     macOS the harness (and every fixture under `os.tmpdir()`) carries `/var/folders/…` while
 *     `process.cwd()` reports the physical `/private/var/folders/…`, so a string compare calls
 *     one directory two and fires this warning on every invocation in a symlinked checkout.
 *  3. The cwd has a `.conductor/` OF ITS OWN. This is the discriminator, and it is what separates
 *     "I meant this repo, the harness meant that one" from every legitimate use. Running the
 *     engine from a subdirectory (`pm/scripts/`) is routine and silent, because a subdirectory has
 *     no conductor. Pointing the engine at a project from a neutral directory — the test harness,
 *     `evals/fixtures.py`, an orchestrator that avoids `cd` — is silent for the same reason. Only
 *     when TWO initialized projects are in play, and the one being written is not the one you are
 *     standing in, is there a choice that could have gone the other way.
 *
 *  A git WORKTREE of the same repository does trip this, and that is correct rather than
 *  collateral: a worktree has its own checkout of `.conductor/state.json`, so writing the main
 *  checkout's copy from inside a worktree changes a different file than the one on screen. */
export function rootDivergence({ env = currentEnv(), cwd = currentCwd() } = {}) {
  const declared = env.CLAUDE_PROJECT_DIR;
  if (!declared) return null;
  // A path that does not exist cannot be realpath'd; resolve() still normalizes it, and a
  // non-existent target is a divergence worth reporting rather than a reason to fall silent.
  const real = (p) => { try { return fs.realpathSync(p); } catch { return path.resolve(p); } };
  const target = real(declared);
  const here = real(cwd);
  if (target === here) return null;
  if (!hasRecordDir(here)) return null;
  return { target, cwd: here };
}

/** Emit the divergence warning, once, naming BOTH repositories. Returns what it reported, or null.
 *
 *  Unconditional by design — NOT gated on PM_QUIET_ENGINE_BANNER or on CLAUDE_PROJECT_DIR being
 *  absent. The engine banner is suppressed whenever CLAUDE_PROJECT_DIR is set, which means the
 *  single condition that redirects every write is also the condition that makes the engine
 *  quietest. A safety line that inherits that is no safety line. */
/** gh#175 — say that this write lands in a tree a deploy can discard.
 *
 *  WARNS AND STILL WRITES. pm is an instruction layer: it reports, it does not decide. Detachment
 *  is a deliberately cheap signal with accepted false positives — a bisect, a review of an old
 *  tag, and every CI checkout, since `actions/checkout` leaves HEAD detached at the sha — so
 *  refusing would break legitimate work to protect against a case the operator can see once it is
 *  named. And since no override ships, a refusal would be unescapable, which is strictly worse
 *  than a line on stderr.
 *
 *  NAMES WHAT WAS WRITTEN, not "the write". `upgrade` writes five things, four of them tracked in
 *  a typical repository, while the sibling suppression removes some of the others — a generic
 *  message would tell the operator a write will be discarded while pointing at the one write that
 *  no longer happens.
 *
 *  NAMES THE TAG when HEAD is exactly at one: `detached at v2.11.0` identifies a deployment to a
 *  reader where `detached` alone does not. `--tags` is load-bearing, because without it `describe`
 *  considers annotated tags only and a deploy that checks out a LIGHTWEIGHT tag is ordinary. The
 *  tag is CONTEXT in the message and never a CONDITION on the check — requiring a tag match would
 *  miss every deploy that checks out a sha, and a signal with silent false negatives is what this
 *  change exists to remove.
 *
 *  Takes the WRITES STRING rather than the verb, so this module imports nothing new — the caller
 *  already holds `VERB_EFFECTS` and constants.mjs stays free of a cycle back through it.
 *
 *  Delivered on STDERR, on the invocation. This capability already requires that a warning is
 *  consumed where it reaches a session; one composed into brief.txt or PROJECT.md is written by a
 *  hook and read back by nothing. */
export function warnDetachedTree(writes) {
  let tag = "";
  try {
    tag = gitOps().describeExactTag();
  } catch { /* no exact tag, or no git — the message stands without it */ }
  errStream().write(
    `conductor: ⚠ DETACHED CHECKOUT${tag ? ` (at ${tag})` : ""} — this tree is not on a branch, so ` +
    "a deploy that checks it out again discards what this command writes.\n" +
    `conductor:   about to write: ${writes || "state"}\n` +
    "conductor:   session bookkeeping is NOT written here (commit watermark, detour log, brief " +
    "snapshot, session claim, activity log), so any of those named above will not happen.\n" +
    "conductor:   if you meant the workspace, run this in the checkout that is on a branch.\n");
}

export function warnRootDivergence(stream = errStream()) {
  const d = rootDivergence();
  if (!d) return null;
  stream.write(
    `conductor: ⚠ WRITING A DIFFERENT REPOSITORY — CLAUDE_PROJECT_DIR points at ${escapeControls(d.target)}\n` +
    `conductor:   You are in ${escapeControls(d.cwd)}, which has a conductor of its own. Every path this ` +
    `command reads or writes belongs to ${escapeControls(d.target)}. Unset CLAUDE_PROJECT_DIR to act here instead.\n`
  );
  return d;
}
