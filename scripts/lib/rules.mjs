// scripts/lib/rules.mjs
// The CLAUDE.md managed rules block: tracker/review-mode-aware instruction text, and
// the idempotent writer that keeps it in sync. Depends on lib/state.mjs,
// lib/constants.mjs and lib/archive-gate.mjs — see the design doc for why this is NOT circular
// with lib/tracker.mjs / lib/review-mode.mjs despite first appearances.
//
// archive-gate.mjs is here for one reason and it is the same one integrity.mjs states: the
// emitted archive command must quote the vocabulary the verb ACTUALLY accepts. `AGENT_OUTCOMES`
// grows, and an emitted command naming a set the verb has outgrown is a command pm emits that
// does not run as written. Nothing under archive-gate.mjs imports back up.

import { DOCS_INDEX_URL, DOCS_MCP_URL, escapeControls } from "./constants.mjs";
import { AGENT_OUTCOMES } from "./archive-gate.mjs";
import { loadState, StateUnreadableError } from "./state.mjs";
import { repoRel } from "./pm-paths.mjs";

/** These readers fall back to a default when state cannot be consulted — EXCEPT when the file is
 *  present and unreadable. A rules block rendered from a guessed "no tracker, standard review" would
 *  be the guess state-file-refuses-to-guess removes, written into a human-owned file. */
function rethrowUnreadable(e) {
  if (e instanceof StateUnreadableError) throw e;
}
import fs from "node:fs";
import path from "node:path";
import {
  DEFAULT_ROLE_MODELS, KNOWN_JOB_ROLES, KNOWN_SPEND_PHASES,
  KNOWN_REVIEW_MODES, RULES_BEGIN, RULES_BEGIN_PREFIX, RULES_END, engineRoot,
  PLATFORM_COMMAND_PREFIX, PLATFORM_RULES_CHAIN, anyInwardProcedureEmittable, inwardProcedureEmittable, outwardApplies,
  itemKeysAreNumbers, mirroredEpicIdPrefix, secondaryInwardProcedureEmittable, trackerScope, usesGhIssueList,
} from "./constants.mjs";
import { rulesTarget } from "./platform.mjs";
import { errStream } from "./invocation.mjs";
import { modelText, profileBlockLines, profileContext, resolveProfile } from "./execution-profile.mjs";
import { spendEnabled } from "./spend-switch.mjs";
import { BOARDS_SECTION, boardsSectionText } from "./boards-switch.mjs";
import { currentOpenspecAddendaSection } from "./openspec-addenda.mjs";
import { OPENSPEC_OPS } from "./openspec-ops.mjs";
import { guardConfigured, spendGuardLines } from "./spend-guard.mjs";
import { CONDITIONAL_SECTIONS, FULL_USAGE, rulesUsage } from "./rules-usage.mjs";

/** The tracker block from state, or null — used to make emitted instructions tracker-aware. */
export function currentTracker() {
  try { const t = loadState().tracker; return t && t.system ? t : null; } catch (e) { rethrowUnreadable(e); return null; }
}

/** state.secondaryTrackers, or [] — absent/undefined on any pre-existing state.json is a valid
 *  "zero secondary trackers configured" state, not an error. */
export function currentSecondaryTrackers() {
  try {
    const st = loadState().secondaryTrackers;
    return Array.isArray(st) ? st : [];
  } catch (e) { rethrowUnreadable(e); return []; }
}

/** Namespace-prefixed upsert key for a secondary tracker entry — `system:repo:<repo>` or
 *  `system:project:<projectKey>`. A bare `system+repo`/`system+projectKey` concatenation would
 *  let a repo-keyed entry collide with a projectKey-keyed entry sharing the same string value
 *  (e.g. {system:"jira",projectKey:"ABC"} vs {system:"jira",repo:"ABC"}) — the namespace prefix
 *  keeps those two shapes distinct. */
export function secondaryTrackerKey(entry) {
  if (entry.repo) return `${entry.system}:repo:${entry.repo}`;
  return `${entry.system}:project:${entry.projectKey}`;
}

/** Upsert `entry` into `state.secondaryTrackers` by secondaryTrackerKey(), merging onto an
 *  existing match (only the passed-in fields change) rather than appending a duplicate. Mutates
 *  and returns `state`. */
export function upsertSecondaryTracker(state, entry) {
  if (!Array.isArray(state.secondaryTrackers)) state.secondaryTrackers = [];
  const key = secondaryTrackerKey(entry);
  const existing = state.secondaryTrackers.find(e => secondaryTrackerKey(e) === key);
  if (existing) {
    Object.assign(existing, entry);
  } else {
    state.secondaryTrackers.push(entry);
  }
  return state;
}

/** Remove the secondary tracker matching `entry`'s key. Returns true if something was removed. */
export function removeSecondaryTracker(state, entry) {
  if (!Array.isArray(state.secondaryTrackers)) return false;
  const key = secondaryTrackerKey(entry);
  const before = state.secondaryTrackers.length;
  state.secondaryTrackers = state.secondaryTrackers.filter(e => secondaryTrackerKey(e) !== key);
  return state.secondaryTrackers.length < before;
}

/** The repo-global review-mode dial, defaulting to "standard" when unset or invalid. */
export function globalReviewMode(state) {
  const m = state && state.reviewMode;
  return KNOWN_REVIEW_MODES.includes(m) ? m : "standard";
}

/** The active review mode. With no `epicId`, the project layer (lane and epic layers do not apply).
 *  With an `epicId`, that epic's EFFECTIVE mode, resolved most-specific-wins by resolveProfile()
 *  (epic, then its lane, then the project, then `standard`) — an epic's value wins even where it is
 *  LOWER than the project's. An adapter over the resolver, so every existing caller is untouched. */
export function currentReviewMode(epicId) {
  try {
    const state = loadState();
    return resolveProfile(state, epicId ? { epicId } : {}).review.value;
  } catch (e) { rethrowUnreadable(e); return "standard"; }
}

/** The profile context `rulesBlock` renders: project scope with no `epicId`, else that epic's
 *  effective values. Falls back to defaults like the other readers when state cannot be consulted. */
export function currentProfileContext(epicId) {
  try { return profileContext(loadState(), epicId); } catch (e) { rethrowUnreadable(e); return null; }
}

/** Is spend tracking on in this repo? The rules block emits its `## Spend tracking` section only
 *  while it is. Falls back to OFF like the other readers when state cannot be consulted, and rethrows
 *  an unreadable file for the same reason they do. */
export function currentSpendTracking() {
  try { return spendEnabled(loadState()); } catch (e) { rethrowUnreadable(e); return false; }
}

/** Is a spend-guard LIMIT configured in this repo? The rules block emits its `## Spend guard` section only
 *  while one is (spend-budget-and-stuck-loop-guard). Falls back to NO like the other readers, rethrowing an
 *  unreadable file for the same reason they do. */
export function currentSpendGuard() {
  try { return guardConfigured(loadState()); } catch (e) { rethrowUnreadable(e); return false; }
}

/** The most the `## Mission` section may weigh, heading included (managed-rules-block). */
export const MISSION_SECTION_MAX_BYTES = 280;

/** The `## Mission` section's text for `state`, or "" while no current mission exists. The statement is cut with an
 *  ellipsis so the whole section, heading included, stays within MISSION_SECTION_MAX_BYTES. Pure over the record, and
 *  read straight from `state.mission` so this module never imports mission.mjs (which imports this one). A VERB-REFRESHED
 *  section (design D15): `mission` rewrites the block when this text changes, and it is outside CONDITIONAL_SECTIONS. */
export function missionSectionText(state) {
  const m = state && state.mission && typeof state.mission === "object" ? state.mission : null;
  const cur = m && m.current && typeof m.current.statement === "string" ? m.current.statement : null;
  if (!cur) return "";
  const bytes = (s) => Buffer.byteLength(s, "utf8");
  const milestone = typeof m.milestoneRelease === "string" && m.milestoneRelease ? m.milestoneRelease : "none";
  const shown = [...escapeControls(milestone)].length > 40 ? [...escapeControls(milestone)].slice(0, 40).join("") + "…" : escapeControls(milestone);
  const head = "## Mission\n\nMission: ";
  const tail = ` Mission milestone: ${shown}. Work that does not serve it needs a stated reason.`;
  const room = MISSION_SECTION_MAX_BYTES - bytes(head) - bytes(tail);
  let statement = escapeControls(cur);
  if (bytes(statement) > room) {
    const cps = [...statement];
    while (cps.length && bytes(cps.join("")) + 3 > room) cps.pop();
    statement = cps.join("").trimEnd() + "…";
  }
  return head + statement + tail;
}

/** The `## Mission` text for the loaded record; "" when state cannot be consulted, like the other readers. */
export function currentMissionSection() {
  try { return missionSectionText(loadState()); } catch (e) { rethrowUnreadable(e); return ""; }
}

/** The `## Boards` text for the loaded record; the default-on text when state cannot be consulted, like the other readers
 *  (over-emitting a pointer never drops a rule). */
export function currentBoardsSection() {
  try { return boardsSectionText(loadState()); } catch (e) { rethrowUnreadable(e); return BOARDS_SECTION; }
}

/** The usage answers the rules block is rendered with: `rulesUsage()` over the loaded record. Falls back
 *  to the FULL block (both true) when state cannot be consulted, the safe failure: over-emitting never
 *  drops a rule. Rethrows an unreadable file for the same reason the other readers do. */
export function currentRulesUsage() {
  try { return rulesUsage(loadState()); } catch (e) { rethrowUnreadable(e); return FULL_USAGE; }
}

/** The platform's invocation form for a pm command. `pmCmd("codex", "status")` -> "/pm-status".
 *  An unrecognised platform falls back to the claude-code form rather than emitting a broken
 *  string -- the rules block must always name SOMETHING invocable. */
export function pmCmd(platform, name) {
  const prefix = PLATFORM_COMMAND_PREFIX[platform] || PLATFORM_COMMAND_PREFIX["claude-code"];
  return `${prefix}${name}`;
}

/** THE RECIPROCAL of the registration step, emitted into EVERY inward procedure (gh-137).
 *
 *  An inward sync creates an epic from an item and, until this step existed, never ended one.
 *  0.27.0 shipped, all twenty of its member issues were closed on the tracker, and all twenty
 *  conductor epics stayed `queued` with no disposition — after which `next` recommended two P0s
 *  that had shipped hours earlier. The signal was in the sync response the agent was already
 *  reading: the list is of OPEN items, so an epic linked to an item that is not in it has an item
 *  that is no longer open.
 *
 *  PROPOSE, NEVER WRITE, and that is the whole reason this is instruction rather than engine.
 *  The outcome and its required reason are a judgment about what happened to the work — shipped,
 *  killed, replaced, abandoned — and pm may not infer one. An engine-written `delivered` would
 *  also be exactly the unreplaceable, provenance-free disposition gh-130 is about.
 *
 *  ABSENCE FROM THE LIST IS NOT PROOF. An item can be missing because it was deleted,
 *  transferred, moved out of the queried scope, or simply not returned; so the item is READ
 *  before anything is proposed. That read is the same one step 5 asks for, which is why the two
 *  sit together.
 *
 *  ALREADY-ARCHIVED EPICS ARE EXCLUDED BY NAME (gh-138). Half of that issue's 59-epic warning is
 *  work that can never happen — archived, or linked to a closed item — and a step that asked the
 *  agent to revisit an ended epic would be adding to precisely the count that makes a true
 *  warning read as a chore nobody starts.
 *
 *  Emitted from ONE declaration into BOTH inward emitters — the primary's inward section and the
 *  secondary loop. Written inline in one of them, the other is the identical sibling site a
 *  diff-scoped review structurally cannot see. */
function closedItemStep(platform, sys, n = 6) {
  return [
    `${n}. For every epic linked to an item HERE that did NOT appear in the open list you just`,
    "   read, that item is no longer open — the reciprocal of step 2, and the half that ends an",
    "   epic rather than creating one. Absence from an open-item list is not proof on its own (an",
    "   item can be deleted, transferred or moved out of this scope), so READ THE ITEM first.",
    "   Then, where the epic's status is not already `archived`, PROPOSE its disposition to the",
    "   user and let them confirm it — never write one unasked:",
    `   \`update-epic <id> --status archived --outcome ${AGENT_OUTCOMES.join("|")} --reason "<why>" --no-deferrals\`.`,
    `   WHICH outcome it is, and the reason that goes with it, is a judgment about what happened`,
    `   to the work; ${sys} closing an item does not say which one and pm will not guess. An epic`,
    "   that is already `archived` owes nothing here — it ended, and a record that ended does not",
    `   need a second ending. Then re-render with \`${pmCmd(platform, "status")}\`.`,
    // This step prints a placeholder id and cannot know the epic, so it cannot omit `delivered` the
    // way the epic-aware renderer does; it says where the epic-aware answer is instead.
    "   For an openspec-lane epic, `delivered` also needs a passing Gate 2 — the archive gate refuses",
    "   it otherwise, and `unconsidered-outcomes` or that refusal names the review to record first.",
  ];
}

/** The gate procedure pm EMITS — as NUMBERED REQUIRED TASK ITEMS, never as review guidance.
 *
 *  The form is load-bearing and it was measured, not guessed: across one audited repository a
 *  rule carried by a mandatory task section reached 14/14 subsequent changes, while the same
 *  rule written as a prose bullet reached 3/15. So this is a LIST that renders numbered, and the
 *  suite fails a bullet.
 *
 *  Declared once here and rendered into the rules block; the `conductor` skill and the command
 *  docs carry the same items as shipped markdown (pm cannot generate its own skill file), and
 *  the suite asserts every surface carries each item so the copies cannot drift.
 *
 *  These bind the text pm OWNS. A change's own `tasks.md` is authored by the `openspec` plugin,
 *  which pm neither owns nor writes — what pm controls is the procedure it hands the agent to
 *  carry into that task list. */
/** The gate-procedure items, and the load-bearing claims each mirrored surface MUST carry.
 *
 *  `mustSay` exists because the drift guard compared TITLES only. Proven live: a mirror's body was
 *  edited to say the OPPOSITE of the generator and the whole suite stayed green — four surfaces
 *  carrying one rule, one fifth of it guarded. The mirrors are deliberately reworded for markdown
 *  (only 1 of 5 bodies matches verbatim), so the guard cannot compare prose; it compares the claims
 *  that must survive rewording. An item added without `mustSay` fails the test rather than
 *  silently widening the gap. */
export const GATE_PROCEDURE_ITEMS = [
  {
    title: "Call-site completeness sweep.",
    mustSay: ["enumerate ALL call sites of the thing being guarded", "DATA reference is a call site",
      // The inverse-operation half. Determiner-free and punctuation-stable on purpose: the
      // mirrors are reworded for markdown and already say "the change" where this text says
      // "this change", so a claim carrying a determiner passes the self-check here and fails
      // every mirror. The last one is the load-bearing claim — soften the rule and the sentence
      // explaining WHY a call-site sweep cannot reach this class is the first thing to go.
      "set against unset, add against remove",
      "name and justify each inverse that is not shipped",
      "shipped without its inverse, and not justified, is a FINDING",
      "whether it can be unwritten"],
    lines: [
      "For every rule, guard or invariant this change introduces",
      "   or modifies, enumerate ALL call sites of the thing being guarded — derived mechanically",
      "   (`rg` for the callers), never a list typed from memory, which goes stale the moment a",
      "   caller is added. Then state where the rule holds and where it does not, and",
      "   justify each omission. A guard added at one call site while an identical sibling site is",
      "   left untouched is a FINDING, not a detail: raise it even though the unedited site never",
      "   appears in the diff. Both gates are diff-scoped and structurally cannot see an edit that",
      "   is absent from a file the diff never touched — the dominant defect class in this",
      "   repository's own audit, ~38 instances in one shard.",
      "   A DATA reference is a call site too: for every field the change adds that holds another",
      "   record's id, enumerate the places that write it, read it and REMOVE it. A deletion path",
      "   that strips one holder and not its siblings leaves a dangling reference — the record",
      "   rendering a pointer to something that no longer exists — and it is invisible to both",
      "   gates for the same diff-scoped reason.",
      "   AN OPERATION HAS AN INVERSE, and the sweep above cannot reach it. For every operation",
      "   this change adds or modifies, enumerate that inverse — set against unset, add against",
      "   remove, append against replace, enable against disable, grant against revoke — then",
      "   name and justify each inverse that is not shipped, exactly as an unguarded call site",
      "   must be. An operation shipped without its inverse, and not justified, is a FINDING.",
      "   The reason the sweep cannot reach this class is mechanical rather than a matter of",
      "   diligence: enumerating the callers of a thing that is written never leads to the",
      "   question of whether it can be unwritten. Measured here, six instances shipped past both",
      "   gates while the call-site obligation was already in force, and the most consequential",
      "   was a safety surface: pre-authorization grants accumulated with no revoke, so turning",
      "   autonomy off left every prior grant intact and turning it back on silently restored",
      "   all of them. It was closed by shipping the inverse — `set-autonomy <id> --revoke` — and",
      "   the evidence is kept rather than deleted, because a practice recorded without what went",
      "   wrong to earn it reads as a preference.",
    ],
  },
  {
    title: "Verify against the commit, not the working tree.",
    mustSay: ["The commit is the unit of verification", "Reading a file in the working tree"],
    lines: [
      "The commit is the unit of verification.",
      "   Reading a file in the working tree is NOT verification. For every task, run",
      "   `git show --stat <that task's sha>` and assert that",
      "   every file the task claims to change appears in THAT commit. A task whose claimed file is",
      "   absent from its commit FAILS, even though the working tree holds the intended edit, the",
      "   suite passes and both gates are green. Audited here: two commits each claimed to remove a",
      "   file's code and neither staged it, because a `git add` with an explicit path list aborted",
      "   on an already-removed path — all four verification layers were reading the working tree,",
      "   so nothing caught it, and it recurred after being written down in a commit message in the",
      "   same epic.",
    ],
  },
  {
    title: "Declare lifecycle bookkeeping.",
    mustSay: ["bookkeeping about the change's own lifecycle", "OR AMENDED",
      "openspec validate --archived", "do NOT wire it into a pm-managed repo"],
    lines: [
      "A task that is bookkeeping about the change's own",
      "   lifecycle rather than its work — above all the task that ARCHIVES THE CHANGE ITSELF, which",
      "   always qualifies — carries the literal marker `<!-- pm:lifecycle -->` ON THE TASK LINE.",
      "   The engine infers this from nothing else: not the wording, not the commands the text",
      "   names, not the position in the file. Mark it at the moment the task source is AUTHORED",
      "   OR AMENDED — a source written before this capability existed gets the marker the first",
      "   time you touch it, or its archive task counts as outstanding work forever.",
      "   The marker is pm's alone and it COLLIDES with an upstream lint: \`openspec validate",
      "   --archived\` knows nothing about it, counts raw checkboxes, and therefore FAILS every",
      "   correctly archived pm change — reporting \`1 incomplete task\` against the same file pm",
      "   reports complete with \`· N lifecycle\`. Its own help text offers it for pre-commit",
      "   linting; do NOT wire it into a pm-managed repo. Nothing clears that failure: ticking the",
      "   archive task would be a false record and dropping the marker would break pm's own archive",
      "   gate. Ignoring a marked line upstream is the clean fix and it is not pm's to make.",
    ],
  },
  {
    title: "Attribute every commit to its epic.",
    // gates-bind-to-verified-evidence: the staleness rule reads EVERY entry, so "the LAST entry is
    // the endpoint" is no longer true and its claim is replaced by the rule that is. The resolution
    // claim guards the other half of that change: a mirror still saying the value is stored as typed
    // would teach an agent that `HEAD` records a moving ref.
    mustSay: ["every attributed commit must be reached by", "stored as its full object name",
      "MUST NOT be attributed"],
    lines: [
      "At the moment each commit is made, record it:",
      "   `update-epic <id> --attribute-commit <sha>`. The engine infers attribution from NOTHING —",
      "   not the files a commit touches, not an epic id in a message — so an unrecorded commit is",
      "   a commit the epic's Gate 2 cannot be checked against. The per-task conventional commit of",
      "   an OpenSpec apply loop always qualifies. Work already in flight is covered too: catch up",
      "   in the order the commits landed, then keep attributing forward. Each value is resolved",
      "   when it is written and stored as its full object name — `HEAD` or a tag records the",
      "   commit it names at that moment, and a value that is not a commit in this clone is",
      "   refused with nothing written. The array is append-only — the engine never reorders it and",
      "   records each commit once (a repeat is a no-op) — and every attributed commit must be reached by a recorded Gate 2",
      "   `headSha` (equal to that head or an ancestor of it), whatever position it holds: one the reviewed",
      "   head does not reach reads as a stale verdict and refuses the archive.",
      "   ONE EXCLUSION, and it is not a judgment call: the commit that moves",
      "   the change's directory (`changeRoot` from `openspec status --change <id> --json`) into its archive,",
      "   and any commit that only relocates or deletes a",
      "   change's artifacts rather than implementing its work, is lifecycle bookkeeping and",
      "   MUST NOT be attributed. That move lands after the reviewed range by construction, so",
      "   attributing it",
      "   makes the epic's own Gate 2 stale at the instant the archive gate reads it. The same holds for",
      "   the lifecycle commits a required task makes AFTER Gate 2 is recorded (the lessons item 7 routes,",
      "   the task-list tick): commit them before recording Gate 2 where you can, and do not attribute",
      "   them where you cannot — the engine says so when an attribution turns the verdict stale, and",
      "   `--withdraw-commit` undoes it.",
    ],
  },
  {
    title: "Review a release's specs against each other.",
    // The third claim is the load-bearing one: the trigger and the verb name would both survive
    // a mirror whose adjudication rule had been deleted or reversed, which is the exact hole
    // `mustSay` was added to close.
    mustSay: ["two or more spec files", "record-cross-spec-review", "A contradiction is never POLISH"],
    lines: [
      "Gate 1 and Gate 2 each take ONE CHANGE",
      "   as their unit, so nothing above them asks whether a release's specs AGREE. Before the",
      `   \`${OPENSPEC_OPS.apply.skill}\` skill runs on any release holding two or more spec files — counted FLAT`,
      "   across its member changes, so one change carrying six specs qualifies — and again after any round",
      "   of concurrent amendment, dispatch FRESH-CONTEXT reviewers at the release's whole spec",
      "   set (one under `standard`, two with different lenses under `thorough`) and ask the six",
      "   questions: contradiction, double ownership, unmeetable requirements, gaps against the",
      "   proposal's Resolves list, vocabulary forks, and shared chokepoints. Split every finding",
      "   into BLOCKS and POLISH, fix the BLOCKS, decline most POLISH and say why — a review of a",
      "   large document always returns something, so \"no findings\" is not a stopping condition.",
      "   A contradiction is never POLISH. Then record the verdict:",
      "   `record-cross-spec-review <releaseId> --verdict pass|fail --reviewer \"<identity>\"`.",
      "   The engine enumerates the spec set from disk and hashes it, so a spec ADDED to the",
      "   release afterwards — or a reviewed spec amended — marks the verdict stale on every",
      "   surface; a set you assert instead would go stale in exactly the way this gate exists to",
      "   catch. Measured here: this pass returned 5 Critical and 10 Important against six specs",
      "   that had each passed `openspec validate --strict` and would each have passed Gate 1",
      "   alone, including a flagship scenario that was unreachable.",
    ],
  },
  {
    title: "End work by recording a disposition.",
    // The enumeration is a DECLARED CLAIM, not only emitted text, and it is derived from the
    // vocabulary rather than typed. The generator renders itself from `AGENT_OUTCOMES`, so the
    // next outcome reaches the emitted block for free — but the three MIRRORS are static markdown
    // and can render nothing, which is exactly how `declined` reached the engine and none of five
    // documented surfaces. With the claim declared here, the drift guard fails the moment a
    // mirror still carries the older, narrower set.
    mustSay: ["ENDS by recording a terminal disposition", "never by removing the record",
      "the gate refuses either half alone", `--outcome ${AGENT_OUTCOMES.join("|")}`],
    lines: [
      "An epic, a story, a deferral or a release",
      "   exclusion ENDS by recording a terminal disposition carrying its required reason, and",
      "   never by removing the record. The archive verb takes TWO halves in ONE invocation — the",
      "   disposition AND a deferral assertion — because the gate refuses either half alone:",
      `   \`update-epic <id> --status archived --outcome ${AGENT_OUTCOMES.join("|")} --reason "<why>" --no-deferrals\``,
      "   (every outcome except `delivered` requires the reason; for an openspec-lane epic, `delivered` also needs a passing Gate 2,",
      "   and `unconsidered-outcomes` or the archive gate's refusal names the review to record first). `--no-deferrals` is the explicit",
      "   \"there are none\" and is a claim, not a default — swap it for `--deferral",
      "   \"<epicId>:<artifact section>\"` where work is now held by a registered epic, or",
      "   `--declined-deferral \"<what>:<why not>\"` where you are deliberately not doing it; both",
      "   repeat, and the engine will not read your artifacts to guess.",
      "   Deletion removes the record of projected work, which is",
      "   precisely what a disposition exists to preserve. `remove-epic` stays available and",
      "   ungated for what it is for: an epic registered in error, a duplicate, a mistake made a",
      "   minute ago — where there is no disposition to record because there was no work.",
    ],
  },
  {
    // gh-127 + gh-132. Both issues are the same move in two directions, and both were filed
    // about a practice that stayed in one repository. The fork is the whole content: the moment
    // of recognition is shared, the destinations are not, and mis-routing buries the finding
    // either way. A required task rather than a prose bullet for the reason this section states
    // out loud — 14/14 against 3/15, and #127 asks for the task form by name.
    title: "Route what the work taught you.",
    mustSay: ["a workaround produces working output", "the evidence goes with it",
      "docs/lessons/", "wrong 7 times in 8"],
    lines: [
      "A change teaches three kinds of thing and each has a",
      "   different destination. Route them BEFORE the change closes, while the evidence is still",
      "   recoverable. Nothing above this asks, so silence here reads as \"nothing was learned\"",
      "   rather than \"nobody looked\", and the two are indistinguishable afterwards.",
      "   A PRACTICE, GATE OR DISCIPLINE you adopted to get this change done: register it as an",
      "   epic, and file it with the tracker as well when it belongs to a product other people",
      "   use. The evidence goes with it — what went wrong that made the practice necessary,",
      "   with numbers. That evidence is the strongest part of the eventual spec and it is",
      "   unrecoverable later; a practice registered without it reads as a preference.",
      "   FRICTION IN THE TOOLING that you routed around: file it — `{{pm:feedback}} [bug|feature]",
      "   \"<summary>\"` for pm itself, and wherever it is tracked for anything else. THIS IS THE",
      "   DIRECTION THAT GETS MISSED, and the reason is mechanical: a workaround produces working",
      "   output, so nothing looks broken and nothing prompts. Hand-editing a file a tool owns",
      "   because no verb exists for it, a command the tool EMITTED that did not run as written,",
      "   a convention you invented that the tool should have supplied, anything you did twice by",
      "   hand that it could have done once — each of those is a filing, not a footnote. Measured:",
      "   two sessions hit one broken recipe in an afternoon, each invented a workaround, neither",
      "   reported it until asked.",
      "   A PROCESS FAILURE — how we work, rather than what the tool should do: a lesson file in",
      "   `docs/lessons/`, carrying its `trigger` written as the situation BEFORE the mistake, a",
      "   concrete `cost`, and `enforced_in` naming where its rule actually binds. Give it a",
      "   `detect:` matcher only where the situation is recognisable with near-certainty — the",
      "   `lesson-advice` hook fires on that matcher before the next mistake, and a hook that is",
      "   wrong 7 times in 8 trains everyone to ignore the one time it is right, so a lesson that",
      "   cannot be matched precisely stays retrieval-only.",
      "   Name which of the three it is out loud. A process lesson filed as a feature request",
      "   never gets built, and a product gap written down as a lesson never gets fixed.",
    ],
  },
  {
    title: "Prove every guard can fail.",
    // mutation-pass-is-a-required-task-item (+ #211). The first five claims are the obligation, its
    // durable committed artifact and the no-guard outcome; the next two are the RED-note rule, which a
    // mirror is likeliest to drop because it reads like style advice; the last names the skill.
    mustSay: ["MUTATE it", "mutation-evidence.txt", "Save and commit the run",
      "A SURVIVING mutant is a finding to fix", "No guard added", "task-relative", "fails after 2.4",
      "when its own task starts", "mutation-pass"],
    lines: [
      "For each guard this change adds, MUTATE it — remove or invert its",
      "   condition — and run the tests: one must fail. Save and commit the run as",
      "   `mutation-evidence.txt` beside the change or plan. A SURVIVING mutant is a finding to fix,",
      "   not a test to delete. No guard added: say so, and why, instead. Write every RED note",
      "   task-relative (\"fails after 2.4\"), never a bare \"fails today\"; re-run it when its own task",
      "   starts. The `mutation-pass` skill carries the method.",
    ],
  },
  {
    // stop-and-escalate-floor (failure-floor). The ALWAYS-ON floor: the spend guard is optional and only counts
    // recorded gate verdicts and tokens, so with it off nothing stopped a fix loop. Emitted for every platform and
    // every setting; no flag, verb or autonomy grant removes it (design D5). The target is named by ROLE so the text
    // stays static while `profile` supplies the model. The per-change tick (state each stop, or "none") is what
    // makes a per-action habit a gate obligation (design D1). 750-byte cap, held by unit/stop-and-escalate-floor.test.mjs.
    title: "Stop and escalate at the second failure.",
    mustSay: ["One retry is iteration", "the second failure of the same kind", "`certify` included",
      "the `review` role resolves to", "default `opus`", "the advisor tool", "At or above that tier: ask the user",
      "No switch or autonomy grant covers continuing", "`record-decision`", "floor override: <what/why/who>",
      "escalate once, to the stricter target (the user outranks a model tier)", "each stop that fired, or \"none\""],
    lines: [
      "One retry is iteration; the second failure of the same kind (same test, finding or error, any role,",
      "   `certify` included) is a STOP. Stop same-tier retries, hand the evidence (output, tries, diff)",
      "   to the model the `review` role resolves to (`profile`; default `opus`; the advisor tool if",
      "   present) and ask what is wrong. At or above that tier: ask the user. No switch or autonomy grant",
      "   covers continuing; note a person's go-ahead (`record-decision`, or `update-epic <id> --notes \"floor",
      "   override: <what/why/who>\"` while tracking is off). A `spend-guard` STOP too: escalate once, to the",
      "   stricter target (the user outranks a model tier). At closeout state each stop that fired, or \"none\".",
    ],
  },
];

/** The items, rendered as a numbered markdown list, in the PLATFORM's command form.
 *
 *  An item's `lines` are stored with `{{pm:<name>}}` wherever a pm slash command is named, and
 *  the placeholder is resolved here through pmCmd(). Hardcoding `/pm:feedback` would leak the
 *  Claude Code namespaced form into the codex block, which reaches its commands as prompt-file
 *  stems (`/pm-feedback`) and would be handed a command it cannot run. Kept as a placeholder in
 *  a STRING rather than making `lines` a function of platform, so the mustSay self-check can go
 *  on reading `item.lines` directly. */
export const gateProcedureLines = (platform = "claude-code") => {
  const resolve = (s) => s.replace(/\{\{pm:([a-z-]+)\}\}/g, (_, name) => pmCmd(platform, name));
  return GATE_PROCEDURE_ITEMS.flatMap((item, i) =>
    [`${i + 1}. **${item.title}** ${resolve(item.lines[0])}`, ...item.lines.slice(1).map(resolve)]);
};

/** The INTAKE section (gh-112) — the numbered procedure that runs when an ask arrives, before
 *  it becomes a row. ALWAYS ON: it is governed by no tracker configuration, because it applies
 *  to every path that registers an epic — the tracker-sync procedures further down, the manual
 *  `epic add`, and a roadmap doc read in-session alike. Written once here and pointed at from
 *  nowhere else, so the three paths cannot come to say different things.
 *
 *  The split it encodes is the one this capability exists to draw: `triage` is MECHANICAL and
 *  produces a candidate set; every decision in steps 2-4 is JUDGMENT and is the agent's. The
 *  engine never claims two asks are the same ask, and the section says so out loud so a reader
 *  does not mistake a lexical surface for an answer.
 *
 *  SIZE. Held under 900 estimated tokens (3,600 bytes) on every platform by a unit test in
 *  `unit/overhead.test.mjs`, so the section stays below the 1,000-token line at which
 *  `docs/measurement/2026-10-feature-switch-audit.md` would call for a switch. The measured
 *  evidence for the lane rule lives in the conductor skill (Intake), not here: this text is
 *  paid for on every session. */
export const intakeLines = (platform = "claude-code") => [
  "## Intake — triage an ask against the whole backlog BEFORE registering it",
  "",
  "The ask is the ONLY moment the whole backlog is cheap to consider: afterwards nothing re-reads it",
  "as a set, so an ask that duplicates existing work in another shape becomes a permanent second",
  "epic. The dedup that exists is IDENTITY-based (same id, or the same `externalUrl`) and catches a",
  "re-run of sync and nothing else. (Evidence: the conductor skill, Intake.)",
  "",
  "1. **Get the candidate set mechanically.** Before any `add-epic`, run",
  `   \`${pmCmd(platform, "triage")} "<the ask, in its own words>"\` (\`--ask=<ask>\` if it starts with \`-\`). It returns the epics that share`,
  "   distinctive vocabulary with the ask (with the shared tokens), the open `releases[]`, the lane",
  "   this repo's routing picks, and the backlog's shape. Its `verdict: null` is not a placeholder: the engine computes",
  "   what is WORTH READING and never decides. A lexical overlap is not a claim that two asks are one.",
  "2. **READ the candidates — do not skim the scores.** Open each one that could plausibly be",
  "   the same work. A high score with unrelated intent is a miss; a low score on an epic whose",
  "   description covers the ask is a hit. That judgment is yours.",
  "3. **Record the relationship you found**, rather than leaving it in the conversation:",
  "   `add-epic … --link \"relates-to:<id>:<why>\"` where the two asks inform each other;",
  "   `--link \"supersedes:<id>:<why>\"` where this ask REPLACES an existing epic — then end the",
  "   superseded one with its own disposition (`--outcome superseded --reason \"<what replaced",
  "   it>\"`): a consolidation that leaves both epics open has consolidated nothing. A candidate",
  "   `triage` marks `superseded: true` is already dead — do not consolidate into it.",
  "4. **Decide the lane; do not inherit it.** `triage` already ran `suggest-lane`; its answer",
  "   reads THE ASK (the words, the size, this repo's `laneRouting` overrides) and nothing else. It",
  "   cannot ask whether this work SERVES something already committed to: pm holds no milestone or product context to weigh beyond the release records `triage` lists. The suggestion is an input;",
  "   the lane is your call. THE TIE-BREAK IS ASYMMETRIC: `claude-code` means no spec,",
  "   no plan, no gate and no stories — right for a sub-2-hour tweak, and a misrouted epic leaves",
  "   no record of what it was FOR. Over-processing costs hours; under-processing costs the record",
  "   permanently. So an unresolved routing question resolves AWAY from `claude-code`, never into it.",
  "   Whenever you register in a lane other than the one routing suggested, say why on the epic:",
  "   `update-epic <id> --notes \"lane: <chosen> not <routed> — <why>\"`. It binds every path",
  "   that registers an epic, the tracker-sync procedures below included.",
  "5. **Say no out loud when the answer is no.** Declining by never registering destroys the",
  "   record that anybody considered it. Register it, then",
  "   `update-epic <id> --status archived --outcome declined --reason \"<why not>\" --no-deferrals`.",
  "   Two commands, deliberately: creating an epic directly at `archived` stamps an engine record",
  "   carrying no reason, which is the silence this step removes.",
  "",
  "**This is not a substitute for the identity dedup in the sync procedures below, and they are",
  "not a substitute for it.** A URL match answers \"have I already mirrored THIS item\"; triage",
  "answers \"is this ask already in the backlog under another name\". Run both.",
];

/** The REPORTING section (gh-90) — where pm's own reporting shape gives way to the user's, and
 *  where it does not. ALWAYS ON: no tracker configuration turns it on or off.
 *
 *  A plugin must not have a house style that outranks the user's. The platform's own precedence
 *  says user instructions outrank a skill's preferences, and a user configures verbosity and
 *  format deliberately, once, globally. But pm's shapes are not uniformly cosmetic, so "defer to
 *  the user" applied flat would delete obligations — which is the same failure the issue reports,
 *  pointed the other way. The line drawn here is CONTENT vs CONTAINER:
 *
 *    RECORDED   — engine writes (`--outcome`/`--reason`, `--no-deferrals`, gate verdicts,
 *                 `--attribute-commit`, `--notify`, `record-reconcile`). Not communication at
 *                 all, so no communication contract reaches them.
 *    PARSED     — a report another AGENT reads back: the child executor's STATUS block (the
 *                 orchestrator branches on `STATUS`), the merge-conflict-resolver's, and the
 *                 reconciler's `VERDICT`, whose value space `record-reconcile` enforces one hop
 *                 later. A wire format between agents, not prose for a human.
 *    NARRATED   — everything a human reads. This is presentation, and it follows the user.
 *
 *  Plus the inheritance rule, which decides what actually reaches a dispatched child: subagents
 *  inherit the CLAUDE.md hierarchy the main conversation loads, `~/.claude/CLAUDE.md` included;
 *  output styles apply to the main conversation ONLY. Without saying this out loud an implementer
 *  reasonably assumes the output style covers the children, and they keep ignoring it. */
export const reportingLines = (platform = "claude-code") => [
  "## Reporting — pm owns what is recorded and what is said; you own how you say it",
  "",
  "This section governs how you REPORT. It never governs what the sections above instruct you to",
  "DO: a brevity contract shortens prose, it does not authorise skipping a required task item, a",
  "gate, or a recorded disposition.",
  "",
  "1. **A recorded fact is not output, and no contract shortens it.** `--outcome` and its",
  "   `--reason`, `--no-deferrals` or the deferrals it stands in for, a gate verdict or its",
  "   withdrawal (`--withdraw-gate-review`), `--attribute-commit` or `--withdraw-commit`,",
  "   `--notify`, `record-reconcile`, `record-cross-spec-review` — these",
  "   are WRITES to `" + repoRel("state.json") + "`, not sentences. Applying a communication preference",
  "   to one is data loss, not brevity.",
  "2. **A report another AGENT reads back is a wire format and does not bend.** The",
  "   `hierarchy-child-executor`'s `STATUS/DONE/DECISIONS/CONCERNS` block, the",
  "   `merge-conflict-resolver`'s, and the `reconciler`'s `VERDICT/AMENDMENTS/NOTES`: the",
  "   orchestrator branches on `STATUS`, and `VERDICT`'s value space is enforced by",
  "   `record-reconcile` one hop later. Keep those field names and that order exactly. The PROSE",
  "   INSIDE a field is ordinary writing and follows item 3 like anything else.",
  "3. **Everything a HUMAN reads follows the user's contract, not pm's.** The consolidated",
  "   end-of-hierarchy report, the end-of-epic autonomy report, the preflight question batch, a",
  `   gate summary, \`${pmCmd(platform, "status")}\` narration, \`${pmCmd(platform, "next")}\`'s recommendation. If the user`,
  "   has an output style, or a communication contract in their CLAUDE.md, render pm's",
  "   human-facing output in THAT shape. pm's headings are a DEFAULT for a user who has",
  "   configured none — not a house style that outranks one. Two competing formats in one",
  "   session is the defect.",
  "4. **Map the content into their shape; never drop it to fit.** Reshaping is always allowed;",
  "   omitting is never. Where the user's shape has no slot for something pm requires — the",
  "   `notifications[]` read-back, the explicit \"are you OK with these?\" checkpoint, the",
  "   deferral list, a blocked child, a `CONCERNS` line worth flagging — ADD a slot rather than",
  "   drop the element. Silently deleting an obligation to fit a terse contract is the same",
  "   failure as imposing pm's format over theirs, pointed the other way.",
  "5. **CLAUDE.md is the only channel that reaches a subagent.** A subagent inherits every level",
  "   of the CLAUDE.md hierarchy the main conversation loads, `~/.claude/CLAUDE.md` included; an",
  "   OUTPUT STYLE applies to the main conversation ONLY and does not reach one. So when you",
  "   dispatch a `hierarchy-child-executor` or the `reconciler` and the user's contract lives",
  "   only in an output style, carry it into the dispatch prompt yourself — otherwise the child",
  "   cannot honour a preference it was never given.",
];

// #105: `gh` and an authenticated GitHub account are an UNDECLARED dependency of the emitted
// `gh issue list` step. THE one declaration of the preflight, so the PRIMARY and SECONDARY
// inward sections cannot come to state it differently — or state it at one site and not the
// other, which is how the direction rule went wrong here before. Unlike `/pm:feedback`, which
// files OUTWARD and has credential-free fallbacks (a prefilled issue form, email), an inward
// sync is a READ of the tracker and has none: anonymous listing is not available, so the honest
// instruction is to say the step cannot run rather than to report a clean sync nobody performed.
const GH_PREFLIGHT =
  "   Preflight, BEFORE running that line: this step needs the `gh` CLI **and** an authenticated " +
  "GitHub account — `command -v gh` and `gh auth status`. If either is missing, say so, name " +
  "what to install or authenticate, and STOP this section; an inward sync is a READ and has no " +
  "credential-free substitute, so reporting a clean sync you could not perform is worse than " +
  "reporting that you could not perform it.";

/** The bound the emitted `gh issue list` step names. A BOUND, not a claim about any repo's size:
 *  `gh issue list` returns 30 items without `--limit`, and every item past the cap was never
 *  registered while the closed-item step proposed archiving each linked epic whose item was on page
 *  two. No fixed number is safe, so the step pairs the bound with a truncation STOP. */
const GH_LIST_LIMIT = 1000;

/** STEP 1 of every inward procedure — THE one declaration, called by the primary's inward section and
 *  by every secondary section, so the two can never again request different fields (the secondary
 *  once listed `number,title,url,labels` and then asked for `<issue-updated-at>`). The listing fetches
 *  every field a later step consumes, and says what to do when it may be truncated. */
function inwardListStep(tracker, sys, scope) {
  if (usesGhIssueList(tracker)) {
    return [
      `1. \`gh issue list --repo ${tracker.repo} --state open --limit ${GH_LIST_LIMIT} --json number,title,url,updatedAt,labels\`.`,
      GH_PREFLIGHT,
      `   If it returns ${GH_LIST_LIMIT} items the list may be truncated: raise \`--limit\` and list again, and`,
      "   do not run the closed-item step on a list that reached its bound — an item missing from a",
      "   truncated list is not an item that closed.",
    ];
  }
  return [
    `1. List ALL open items in ${sys}${scope ? ` (${scope})` : ""} with your own tooling — every page — reading each`,
    "   item's key, title, url and updated timestamp. If your tooling cannot return every page, do not",
    "   run the closed-item step on a partial list — an item missing from it is not an item that closed.",
  ];
}

/** The dedup step, shared by the primary inward sync and every secondary tracker's (one line, so the
 *  archived-holder rule cannot hold in one procedure and not the other). Reads the record; reading `.conductor/state.json` is not an edit, and pm
 *  ships no `/pm:epic list` command to point at. */
const dedupStep = () => [
  "2. For each item, check `" + repoRel("state.json") + "` for an epic whose `externalUrl` matches that",
  "   item's URL — if so, skip it (already mirrored; re-running sync must never create a duplicate",
  "   epic for the same item). Match on `externalUrl` when both sides carry one, never on a bare",
  "   `externalId`: item numbers are unique only within one tracker/repo, so two trackers can each",
  "   hold an item numbered the same without those being the same item. Where one side has no URL,",
  "   they are not a duplicate either — a URL-less legacy epic must not block a genuinely distinct item.",
  "   An ARCHIVED epic still holds its item's URL — the engine refuses a second epic for it and names",
  "   the holder. When an item comes back REOPENED, never register a second epic for it: propose",
  "   `update-epic <id> --status untriaged` on the archived holder to the user instead.",
];

/** The registration step, shared: the quoting instruction, then the line, then lane routing. Item
 *  values (title, url, a non-numeric key) are THIRD-PARTY TEXT: the recipe tells the agent how to
 *  make each one shell word, and places the title and url where the engine reads them as values
 *  whatever their shape (`--title=`, `--external-url=`, `suggest-lane --ask=`). Quoting changes what
 *  the shell passes, never the token the engine classifies — so both halves are needed. */
function registrationStep(platform, tracker) {
  const prefix = mirroredEpicIdPrefix(tracker);
  const numeric = itemKeysAreNumbers(tracker);
  const idPart = numeric ? "<issue-number>" : "<issue-key-slug>";
  const keyPart = numeric ? "<issue-number>" : "<issue-key>";
  const itemPlaceholders = numeric ? "`<issue-title>`, `<issue-url>`" : "`<issue-title>`, `<issue-url>`, `<issue-key>`";
  return [
    "3. Otherwise register a new untriaged epic, running this line as written with only its",
    "   placeholders filled in. Fill every placeholder taken from the item — " + itemPlaceholders + " — as",
    "   ONE shell-quoted word: wrap the value in single quotes and write each `'` inside it as `'\\''`.",
    "   Never use double quotes: `$(…)`, backticks and `\"` inside them change the command. Keep",
    "   `--title=` and `--ask=` attached to their values: that is what lets a title that starts with",
    "   `-` reach the engine as a title.",
    `   \`add-epic --id ${prefix}-${idPart} --title=<issue-title> --status untriaged --external-id ${keyPart} --external-url=<issue-url> --external-updated-at <issue-updated-at> --lane <lane> --priority P2 --summary=<one-line summary>\``,
    "   Write `<one-line summary>` from the item's body: one line, at most 200 characters, in your own",
    "   words and never the raw body, as ONE single-quoted word like the other placeholders. When the",
    "   body gives nothing to summarise, leave `--summary=` off rather than invent one.",
    ...(numeric ? [] : [
      "   `<issue-key-slug>` is the item's key lowercased with every run of characters outside `a-z0-9`",
      "   replaced by `-` (`ABC-123` → `abc-123`), so distinct keys derive distinct ids.",
    ]),
    "   Take `<lane>` from LANE ROUTING, never a fixed value: run `suggest-lane --ask=<issue-title>`",
    "   and use the lane it returns; when it returns none, apply this repo's generic lane",
    "   heuristic. The lane decides whether the work leaves any spec, plan or gate record, so",
    "   a hardcoded one decides that silently for every mirrored item. If the routed lane is",
    "   wrong for a particular item, register it in the lane you judge correct and record the",
    "   reason on the epic: `update-epic <id> --notes \"lane: <chosen> not <routed> — <why>\"`.",
    `   The id is DERIVED, never invented: \`${prefix}-${idPart}\` — this tracker's system and scope,`,
    "   then the item's own key. The same item therefore yields the same epic id in every repo and",
    "   every session, so a second registration of it is refused as a duplicate instead of landing as",
    "   a second epic under a different invented slug, and the same key in two different trackers",
    "   derives two DISTINCT ids. Use a `P0`/`P1`/`P2`/`P3` label's priority when the item carries",
    "   one, `P2` otherwise.",
  ];
}

/** The watermark step, shared by the primary and every secondary inward procedure: listing alone
 *  never advances a watermark. */
const watermarkStep = (n) => [
  `${n}. For every epic ALREADY linked to an item here, compare that item's tracker-side`,
  "   updated timestamp against the epic's `externalUpdatedAt` watermark, and READ the ones",
  "   whose timestamp is newer. Record what you read with `update-epic <id>",
  "   --external-updated-at <iso>` (or `record-tracker-refresh` when you owe a verdict) —",
  "   seeing an item in the list response is not reading it, so listing alone must never",
  "   advance the watermark or sync erases the drift it exists to find.",
];

/** The `## Execution profile` section's value lines: the project's (or one epic's) resolved values,
 *  each with its source, then one line per lane override. `profile` is `profileContext()`'s answer;
 *  absent (a caller that has no state), the defaults are shown. */
function profileScopeLines(profile, mode) {
  const ctx = profile || { scope: "project", view: resolveProfile({ reviewMode: mode }), lanes: [] };
  const lines = [ctx.scope === "epic" ? `Effective values for epic \`${escapeControls(String(ctx.epicId))}\`:` : "Project values:"];
  for (const l of profileBlockLines(ctx.view)) lines.push(`- ${l}`);
  if (ctx.lanes.length) {
    lines.push("", "Lane overrides:");
    for (const l of ctx.lanes) lines.push(`- ${l}`);
  } else {
    lines.push("", "Lane overrides: none.");
  }
  return lines;
}

/** The `## Spend tracking` section (token-spend-tracking-per-epic D10), emitted ONLY while tracking is
 *  on. It is the whole reason attribution costs an agent one line per dispatch and no tool call: the
 *  marker is what lets a sub-agent's tokens be credited to an epic. The role and phase lists are
 *  rendered from the constants, never typed here, so a role added to KNOWN_JOB_ROLES appears at once.
 *  The marker line sits in a code span so the instruction checker treats it like every other shipped
 *  invocation. Off, this returns nothing: a user who never opts in pays zero rules-block bytes. */
function spendTrackingLines() {
  return [
    "## Spend tracking",
    "",
    "Spend tracking is on. `spend` builds a per-epic token ledger from Claude Code's own transcripts; a",
    "sub-agent's tokens are credited to an epic ONLY if you say which one. Begin EVERY sub-agent",
    "dispatch prompt with one line, on a line of its own and in exactly this form (the text between the",
    "backticks, written without them, since the line must start with `pm-spend:`):",
    "",
    "`pm-spend: epic=<id> role=<role> phase=<phase> [round=<n>]`",
    "",
    `- \`epic\` — the id of the epic the work serves.`,
    `- \`role\` — one of ${KNOWN_JOB_ROLES.map((r) => `\`${r}\``).join(", ")} (the job roles the execution profile uses).`,
    `- \`phase\` — one of ${KNOWN_SPEND_PHASES.map((p) => `\`${p}\``).join(", ")}.`,
    "- `round` — optional, a positive integer, 1 when omitted. A review gate's retry is `phase=review`",
    "  with `round` above 1.",
    "",
    "A dispatch without the marker is counted as unattributed.",
    "",
  ];
}

export const PROCEDURES_HEADING = "## Procedures emitted on use";

/** The always-on pointer that stands in for an absent usage-conditioned section (gh-cfdude-pm-248 D3):
 *  one line per ABSENT procedure, naming the skill to load before its first use, so a rule that governs
 *  the first write ("before flipping the switch") is never first met after it. Empty while both
 *  sections are carried. At most 400 bytes, held by a test. The command spans are written as the
 *  runnable forms the emitted-invocation sweep accepts. */
export function proceduresEmittedOnUseLines(usage = FULL_USAGE) {
  if (usage.autonomy && usage.releaseCandidate) return [];
  return [
    PROCEDURES_HEADING,
    "",
    ...(usage.autonomy ? [] : ["- Before `set-autonomy <id> --context \"<note>\"`, load the `conductor` skill's \"Epic-level autonomy — the preflight scan\"."]),
    ...(usage.releaseCandidate ? [] : ["- Before `release <id> --intent \"<why>\"`, load the `release-candidate` skill."]),
    "",
    "The omitted section joins this block once its feature is in use.",
    "",
  ];
}

export function rulesBlock(tracker, reviewMode, secondaryTrackers = [], platform = "claude-code", profile = null, spend = false, guard = false, usage = FULL_USAGE, missionSection = "", boardsSection = BOARDS_SECTION, initiativesSection = "", missionNonGoalsSection = "", openspecSection = "") {
  const mode = KNOWN_REVIEW_MODES.includes(reviewMode) ? reviewMode : "standard";
  // NO VERSION NUMBER IN THIS BLOCK, and the omission is the design.
  //
  // Gate 2 first found the sentence naming the RENDERING ENGINE's version while claiming to
  // describe THE REPO — a fixture stamped 0.20.0 rendered "this repo runs pm 0.37.0". Reading
  // state.pmVersion instead fixes that one case and breaks a load-bearing invariant: conductor-15
  // 7.2 asserts the block a repo reads is IDENTICAL before and after an upgrade, because a
  // migration records behavior and must not alter what anyone reads. Any embedded version
  // violates that by construction, whichever source it reads.
  //
  // The deeper half of the same finding settles it: the block is STATIC and the plugin is not, so
  // an embedded version is a snapshot that goes stale the moment the plugin updates without
  // /pm:upgrade running here — which is exactly the skew case the sentence existed to warn about.
  // `/pm:changelog` COMPUTES the answer instead of snapshotting it, so the warning points there
  // and asserts no number of its own.
  // The built-in default pair of EVERY role, rendered from the one table (execution-profile-planning-and-
  // light-roles D5): the value lines below show RESOLVED pairs, which hide the default of any role a layer
  // overrides, so this sentence is the one place the floor is always visible.
  const roleDefaults = KNOWN_JOB_ROLES.map((r) => `${r} ${modelText(DEFAULT_ROLE_MODELS[r])}`).join(", ");
  const lines = [
    RULES_BEGIN,
    "## PM Conductor — operating rules",
    "",
    "This repo is managed by the `pm` plugin. The conductor sits ABOVE OpenSpec and Superpowers.",
    "Epics are **lane-agnostic** (openspec | superpowers | claude-code | decision | external);",
    "OpenSpec is one lane. Stories come from each epic's source (OpenSpec `tasks.md`, a Superpowers",
    "plan, or a manual list). Follow these rules:",
    "",
    "1. **Detours** — when something blocks the active epic, CLASSIFY before fixing:",
    "   - *Minimal* (small, self-contained, no design ambiguity): fix → test → commit → push,",
    `     then run \`${pmCmd(platform, "detour")} --minimal "<what>"\` so it is recorded in \`${repoRel("detours.log")}\`.`,
    "     Then resume.",
    `   - *Substantial* (own design / changes shared behavior / multi-step): run \`${pmCmd(platform, "detour")}\`.`,
    "     It becomes its own epic in the appropriate lane (OpenSpec proposal, Superpowers plan,",
    "     etc.). Register that epic FIRST, then PUSH the current one onto the detour stack with",
    "     `push-detour <parent> --detour <new-id> --reason \"<why>\" (--reconcile | --no-reconcile)`.",
    "     NEVER hand-edit `" + repoRel("state.json") + "` to push or pop a frame. The verb IS the",
    "     transition, and it is what supplies the validation, the write-conflict guard, the",
    "     read-back verification and the Honcho line a hand-edit has none of. Exactly one of the",
    "     two reconcile flags is REQUIRED and there is no default: whether the detour can",
    "     invalidate the paused epic's plan is a judgment, and a default makes an absent decision",
    "     look like a considered one. Say `--reconcile` unless you are certain the detour touches",
    "     nothing the paused epic depends on.",
    "2. **State of record is `" + repoRel("state.json") + "`.** After any change to epics, status,",
    `   priority, or the detour stack, re-render with \`${pmCmd(platform, "status")}\`. Never hand-edit \`PROJECT.md\`.`,
    `3. **Resuming after a detour** — use \`${pmCmd(platform, "resume")}\`, which pops the frame with`,
    "   `pop-detour [<paused-id>]` — again a verb, never a hand-edit. It removes the frame,",
    "   resumes the epic and writes `reconcileNeeded` in the SAME write, which is what makes the",
    "   obligation survive the frame's removal. If the popped frame had",
    "   `reconcileOnResume`, run the reconcile gate (reconciler agent) BEFORE writing code,",
    "   then write its verdict back durably with `record-reconcile <id> --detour <detourId>",
    "   --verdict valid|invalidated --amendments none` (the reconciler's `AMENDMENTS: none`), or",
    "   one `--amendment \"<line>\"` per other AMENDMENTS line — this attaches",
    "   `{verdict, amendments, reconciledAt}` to the paused epic's link to that detour, instead of",
    "   the judgment only ever living in conversation. It is accepted only for a detour pushed",
    "   `--reconcile` and already popped, and `reconcileNeeded` clears only when no such detour is",
    "   left unanswered; `pop-detour` names every detour owed.",
    "   A BASH WRITE IS A WRITE TOO: a heredoc redirection, an in-place `sed`, a `tee`, a",
    "   copier or anything else that puts bytes in a file is forbidden while the reconcile is owed,",
    "   exactly as `Edit` is. The PreToolUse guard mechanically blocks a closed list of those",
    "   shapes, and that list is incomplete BY CONSTRUCTION — a path built from a variable, an",
    "   `eval`, a script invoked by name, an interpreter given inline source all pass it. Passing",
    "   the check is not permission; this line is the obligation and the check is only its backstop.",
    "4. **Honcho** — on every PUSH and POP, also write a one-line memory to Honcho",
    "   (\"paused X for Y\" / \"resumed X, reconciled vs Y\") so the relationship survives outside",
    "   this repo. `push-detour` prints the PUSH line for you and logs it to",
    "   `" + repoRel("honcho-memories.log") + "`; paste it into your Honcho tool call. `pop-detour` prints",
    "   the POP line only when nothing needs reconciling — with a gate armed, \"reconciled vs Y\" is",
    "   not yet true, so emit it with `honcho-memory pop <id> \"<detour>; reconcile = …\"` after the",
    "   verdict. The engine formats and logs; it never calls Honcho itself.",
    "5. **Keep `tasks.md` checkboxes truthful** — they are the source of truth for story progress.",
    "6. **Roadmap as backlog** — work you intend to do but haven't proposed yet can be",
    `   registered now with \`${pmCmd(platform, "epic")} add … --status planned\` (any lane). Planned epics show`,
    "   as ordered backlog in `PROJECT.md` and a `planned: N` count in the briefing, without a",
    `   "no change on disk" warning; \`${pmCmd(platform, "sync")}\` flips an openspec planned epic to untriaged once`,
    "   its change is proposed. Have a roadmap doc? Read it in-session and load each item this way.",
    "7. **Delegate discovery. If you do not already know the file path, do not go looking",
    "   yourself.** A subagent's transcript never enters yours — only its final report does — so",
    "   an open-ended read costs a conclusion instead of a transcript when it is delegated.",
    "   \"Where is X handled\", \"does a spec for this already exist\", \"what does this epic touch\",",
    "   \"what did the last three changes here do\": dispatch an `Explore` or `general-purpose`",
    "   subagent and use what it concludes. Reserve an INLINE read for the narrow case where you",
    "   already know the exact file and want one value out of it.",
    "   This binds the ORCHESTRATING agent, which is the half that has no such rule: a dispatched",
    "   child is already told to return a fixed report and not to narrate. It binds hardest across",
    "   a hierarchy run or a multi-epic backlog, where your context survives many epics and is",
    "   therefore the scarce resource — discovery you perform inline is paid for once per epic and",
    "   never reclaimed.",
    "   DELEGATING NEVER WEAKENS A FULL-READ REQUIREMENT. Where this instruction demands the whole",
    "   document — the epic-level-autonomy preflight scan, and re-reading an epic's source before",
    "   it becomes the work — the subagent reads the whole document and returns the finding. What",
    "   is forbidden is substituting a keyword grep for a full read, and that is forbidden",
    "   whoever performs it.",
    "",
    "## Getting help with pm — two channels, and which one can lie",
    "",
    '**The INSTALLED engine is the authority on what it accepts.** `node "$ENGINE" <verb> --help`',
    "(resolve `$ENGINE` the way pm's own command docs do) prints that verb's real flags, projected",
    "from its own registry — version-exact by construction. Use it before reading engine source.",
    "",
    `**For procedure and rationale:** ${DOCS_INDEX_URL} indexes the docs (entries are`,
    `already markdown); a free, no-auth MCP at ${DOCS_MCP_URL} answers in one call.`,
    "",
    "**The site documents the LATEST release, which may be newer than the pm running here.** A flag",
    `it shows that your engine refuses is a version gap, not a bug — \`${pmCmd(platform, "changelog")}\` says which.`,
    "",
    "## The gate procedure — required task items",
    "",
    "Every item below is a NUMBERED REQUIRED TASK ITEM in the change's own task list, carried",
    "into both gates. They are not review guidance and must not be restated as prose bullets:",
    "measured across one audited repository, a rule carried by a mandatory task section reached",
    "14/14 subsequent changes, while the same rule written as a prose bullet reached 3/15.",
    "",
    ...gateProcedureLines(platform),
    "",
    ...intakeLines(platform),
    "",
    ...reportingLines(platform),
    "",
    ...(usage.autonomy ? [
    "## Epic-level autonomy",
    "",
    "An epic's `autonomy` block (`" + repoRel("state.json") + "`) can grant it broad execution trust —",
    "`level: \"off\"` by default (today's behavior, unchanged). Setting `level: \"autonomous\"`",
    "removes the need to ask before each phase transition, but NEVER removes a genuine safety stop.",
    "This is development-time only — it never covers actions with irreversible EXTERNAL side",
    "effects (sending email/Slack, deploying to production, third-party API calls, pushing to a",
    "shared branch); those are out of scope regardless of autonomy level.",
    "",
    "1. **Preflight before flipping the switch** — see the `conductor` skill's",
    "   \"Epic-level autonomy — the preflight scan\" section for the full process. In short: read",
    "   the epic's full source, produce a short batch of destructive-risk-points +",
    "   genuine-unknowns questions, get the user's answers, THEN record them:",
    "   `set-autonomy <id> --preauthorize \"<action>:<reason>\"` / `--context \"<note>\"`, and only",
    "   then `set-autonomy <id> --level autonomous`. For routine, repeated categories of action",
    "   instead of enumerating each one, use the shorthand",
    "   `--preauthorize \"category:<filesystem|network|schema|external-api>:<reason>\"` — see the",
    "   `conductor` skill's \"Epic-level autonomy\" section for the exact keyword heuristic each",
    "   category matches at decision-rule time.",
    "2. **Execution-time decision rule** — check every destructive action against these, in",
    "   order, before treating it as a stop:",
    "   a. Already pre-authorized in the preflight — either an exact `action` match or the",
    "      action falls under a granted `category` (per the category heuristic)? → proceed,",
    "      record via `--notify`. A REVOKED grant covers NOTHING, and neither does a grant that",
    "      names nothing — an empty action or category, which a state file written before the",
    "      revoke shipped can still hold and which no `--revoke` can name. Both authorise nothing",
    "      whatever the level says, and `set-autonomy <id> --level autonomous` prints the live",
    "      grants it is arming so you can read what is actually in force.",
    "   b. No backup/restore path exists? → STOP regardless of autonomy level.",
    "   c. Destructive but restorable (backed up first)? → WARN — `--notify` it immediately, proceed.",
    "   d. No context to act on? → STOP — a real gap, not a false stall.",
    "   e. Consequential and not yet notified? → `--notify` it immediately, then proceed.",
    "3. **Notify incrementally, not at the end** — `--notify` writes durably to `state.json`'s",
    "   `notifications[]` the moment a WARN-class (c) or consequential (e) decision is made. Do this",
    "   AS EACH DECISION HAPPENS, not batched — a session can be compacted or interrupted mid-epic,",
    "   and anything not yet `--notify`'d is lost when that happens.",
    "4. **End-of-epic report** — on completion, read back the accumulated `notifications[]` and",
    "   report what was asked, what was done, and the decisions made in the user's absence (drawn",
    "   from that log, not from memory), with an explicit \"are you OK with these?\" checkpoint, THEN",
    "   run tests. Leave room to iterate — including rewriting code — if the user is not satisfied.",
    "",
    ] : []),
    ...proceduresEmittedOnUseLines(usage),
    "## Execution profile",
    "",
    "How intensely to review, which model and effort each job role runs on, and how often you report.",
    "Each field resolves independently, most specific first: the epic's own value, else its lane's,",
    `else the project's, else the built-in default (review \`standard\`, verbosity \`quiet\`, and per model role: ${roleDefaults}).`,
    "Set the project or a lane with `set-profile` (every set has an `--unset`); an epic sets its own",
    "through `add-epic`, `add-many` or `update-epic`; `profile` prints the effective values with the layer each came from",
    "(pass its `--epic` flag for one epic). The engine records and emits the profile — it never",
    "dispatches an agent or checks which model ran.",
    "",
    ...profileScopeLines(profile, mode),
    "",
    `**Before dispatching a job** (${KNOWN_JOB_ROLES.join(", ")}), resolve the active epic's`,
    "profile and run that job's role on its `{model, effort}` where your platform lets you set them",
    "per dispatch. Where it does not, say so rather than implying it was applied.",
    "",
    "**One-shot build.** To have a top-tier model build an epic straight off its finished plan, set",
    "`--model implement=fable:<effort>` on that epic: an override of `implement`, not a separate role.",
    "",
    "**Verbosity:** `quiet` — one completion message per epic; `verbose` — a message at each phase",
    "transition and gate.",
    "",
    "**Review mode.** Review intensity is a bounded dial, not a free-form call each time — set via",
    "`set-review-mode --mode <off|standard|thorough>` (default: `standard` if never set).",
    "",
    "| Mode | Reviewer budget | Trigger |",
    "|------|-----------------|---------|",
    "| `off` | none — self-review only | tiny, low-risk, single-file claude-code tweaks |",
    "| `standard` | one fresh-context reviewer per gate | the default: OpenSpec Gate 1/Gate 2, a Superpowers task review |",
    "| `thorough` | two independent fresh-context reviewers per gate; adjudicate any disagreement yourself | schema/migration changes, security-sensitive work, or anything explicitly flagged high-stakes |",
    "",
    `Current mode: **${mode}**.`,
    "",
    ...(spend ? spendTrackingLines() : []),
    ...(guard ? spendGuardLines() : []),
    ...(missionSection ? [...missionSection.split("\n"), ""] : []),
    ...(missionNonGoalsSection ? [...missionNonGoalsSection.split("\n"), ""] : []),
    ...(initiativesSection ? [...initiativesSection.split("\n"), ""] : []),
    ...(usage.releaseCandidate ? [
    "## Release candidate",
    "",
    "Building a release from several changes? Do not run a Gate 2 round per change: batch the work by",
    "area, merge every worktree branch into ONE candidate branch (`rc/<releaseId>`), review that",
    "candidate ONCE, and push once. The `release-candidate` skill carries the procedure — load it",
    "before you start. Two rules to get right without it:",
    "",
    "- **The budget is the highest review among the candidate members.** The converged review runs at",
    "  the highest effective `review` of the members not yet archived that have built work in the",
    "  range (`thorough` two independent reviewers, `standard` one, `off` your own self-review), so one",
    "  `thorough` member makes the whole candidate `thorough`.",
    "- **One round; only a Critical reopens it.** An Important finding is fixed and re-tested, not",
    "  re-reviewed; a Minor one is logged and never re-reviewed.",
    "",
    "Recording: attribute each fix commit to the member whose code it fixes, then record the verdict",
    "with `record-gate-review` as Gate 2 for EACH candidate member at the SAME base and head, after",
    "the last fix has merged. A verdict recorded before a fix is stale. `release show` reads whether the",
    "members converged.",
    "",
    ] : []),
    "## Feedback — don't let friction stay silent",
    "",
    "If you hit a bug, a missing CLI verb, an unexpected limitation, or repeated friction",
    "working with this plugin — in this repo or any repo using it — don't just work around it",
    `and move on. File it: \`${pmCmd(platform, "feedback")} [bug|feature] "<summary>"\` against \`cfdude/pm\`, or ask`,
    "the user \"want me to file this as feedback?\" if you're not sure it's worth it. The failure",
    "mode this guards against is silent: hand-editing `" + repoRel("state.json") + "` to flip a story's",
    "`done` flag (no CLI verb exists for it) recurred across several separate sessions before",
    `anyone reported it, even though \`${pmCmd(platform, "feedback")}\` existed the whole time. A filed issue is`,
    "cheap; an unreported recurring papercut is not — silent pain is where a product fails its",
    "users.",
  ];
  if (tracker && tracker.system) {
    const sys = tracker.system;
    // What the tracker names as its scope, read from the ONE definition (constants.mjs's
    // trackerScope) rather than picked out of the tracker object here. The inward section
    // cannot be emitted without it — a "list open items in <scope>" step with nothing to
    // substitute is a command that cannot run as written, which is the rule this block is
    // held to. The outward heading keeps its own projectKey-only suffix: it names the
    // tracker for a human and has never depended on a scope being present.
    const scope = trackerScope(tracker);
    const outwardScopeSuffix = tracker.projectKey ? ` · ${tracker.projectKey}` : "";
    // DIRECTION decides this, never the vendor's name. The test that used to live here
    // (`sys !== "github-issues"`) encoded one repo's convention as a property of a vendor, and
    // it was applied at this emitter and not at the brief's — so a github-issues repo received a
    // rules block with no outward instructions and a brief demanding outward action for 29
    // epics (#109). `outwardApplies` is resolved once in constants.mjs and read by both.
    if (outwardApplies(tracker)) {
      lines.push(
        "",
        `## External tracker sync (${sys}${outwardScopeSuffix})`,
        "",
        `This repo mirrors conductor epics to **${sys}**. YOU (the interactive agent) own this sync —`,
        `the pm plugin NEVER calls ${sys} itself. On these events, perform the matching action with`,
        "your own tooling (MCP, connector, CLI — whatever this project uses):",
        `- A real epic has no \`externalId\` → create the ${sys} issue, then record its key with`,
        `  \`${pmCmd(platform, "epic")}\` → \`update-epic <id> --external-id <KEY> --external-url <url> --external-updated-at <iso>\``,
        "  (`<iso>`: the created issue's own updated timestamp, so the link starts with a watermark).",
        "- An epic moves to a status with a `statusIntent` (e.g. active/archived) → transition the",
        "  linked issue toward that SEMANTIC target, resolving the real workflow transition yourself.",
        `- A parent epic → create it as a ${sys} epic and link its children.`,
        "The SessionStart brief lists epics not yet mirrored under `TRACKER SYNC`. Status-transition",
        "sync is your responsibility on every status change (the brief does not fabricate it).",
      );
      // The paragraph cites the autonomy decision rule's item (d), so it is emitted only while that
      // section is (gh-cfdude-pm-248 D1): no line may point at an absent section.
      if (usage.autonomy) lines.push(
        "",
        "**Epic-level autonomy on tracker-linked epics:** before running the preflight scan on a",
        `tracker-linked epic, pull the ${sys} issue + its child stories/subtasks with your own`,
        "tracker tools (the same ones you use for status sync) — that IS its source, not a local",
        "file alone. Mirror the preflight Q&A as a comment on the issue for visibility — this is a",
        "non-authoritative echo, `" + repoRel("state.json") + "` stays the sole source of truth. If the",
        "tracker issue changes materially after the preflight snapshot, treat that as decision-rule",
        "item (d) — mid-run drift is a new genuine unknown, not something autonomy silently absorbs.",
      );
    }
    // The inward section needs its OWN predicate, separate from direction: a tracker whose
    // direction includes `inward` but which names no scope has nothing to put in the "list open
    // items in …" step, and pm may not emit a command line with an unfilled placeholder.
    if (inwardProcedureEmittable(tracker)) {
      // Vendor-neutral by construction. `github-issues` keeps its literal `gh issue list` step —
      // the one system whose CLI pm can name concretely — and every other system receives the
      // same "list open items … with your own tooling" phrasing the SECONDARY path has emitted
      // all along. The primary slot alone lacked it, which is why an inward jira tracker could
      // not be expressed at all.
      const gh = usesGhIssueList(tracker);
      lines.push(
        "",
        gh ? `## GitHub issue sync (${scope})` : `## Inward tracker sync (${sys} · ${scope})`,
        "",
        `This tracker is inward: open items in ${sys} become conductor epics, same pattern as the`,
        "OpenSpec/Superpowers auto-registration `sync` already does for on-disk changes/plans. The",
        `pm plugin NEVER calls ${sys} itself — as part of running \`${pmCmd(platform, "sync")}\`, YOU (the interactive`,
        "agent) do:",
        ...inwardListStep(tracker, sys, scope),
        ...dedupStep(),
        ...registrationStep(platform, tracker),
        "4. Set `--title` from the item title so the epic is legible before you triage it further.",
        ...watermarkStep(5),
        ...closedItemStep(platform, sys),
      );
    }
  }
  // SECONDARY sections are NOT governed by the scope-lessness rule that guards the primary's
  // inward section above, and that is deliberate: `tracker-sync` says the requirement "MUST NOT
  // be generalized to them", because a secondary is pinned inward by definition and
  // registration already refuses one carrying neither `--repo` nor `--project`. The gate here
  // is therefore "is this a registered secondary" and nothing more — and it is the SAME
  // predicate `anyInwardProcedureEmittable` consumes, so this emitter and the completion-sync
  // reminder below cannot answer the same question differently. They did: this loop's guard was
  // written out locally while the reminder ran every secondary through the PRIMARY's predicate.
  //
  // The scope is read through `trackerScope` rather than re-derived as `st.repo ||
  // st.projectKey` here. A second local reading is how the heading came to name a scope the
  // emitted `add-epic --id` line rendered as `null`. `role` is normalized because registration
  // stamps it and this reading depends on it — a legacy entry written without it must not fall
  // through to the primary's vendor rule.
  for (const raw of Array.isArray(secondaryTrackers) ? secondaryTrackers : []) {
    if (!secondaryInwardProcedureEmittable(raw)) continue;
    const st = { ...raw, role: "secondary" };
    const scope = trackerScope(st) || "";
    lines.push(
      "",
      `## Secondary tracker sync (${st.system}${scope ? ` · ${scope}` : ""})`,
      "",
      `This is a SECONDARY tracker — inward pull + completion writeback only. YOU (the interactive`,
      `agent) own this sync — the pm plugin NEVER calls ${st.system} itself. A secondary tracker`,
      "NEVER gets outward-created issues: a new local epic, or an epic's status change, never",
      "causes you to create or transition an issue here — that stays exclusive to the primary",
      "tracker above (if configured).",
      "",
      `**Inward pull** — as part of running \`${pmCmd(platform, "sync")}\`:`,
      ...inwardListStep(st, st.system, scope),
      ...dedupStep(),
      ...registrationStep(platform, st),
      ...watermarkStep(4),
      ...closedItemStep(platform, st.system, 5),
      "",
      "**Completion status writeback** — when an epic whose `externalUrl` matches this secondary",
      // Only a repo that HAS the owner/name shape (a github-issues repo usesGhIssueList() accepts) is
      // set in a code span. Any other — a legacy malformed github-issues value, or a repo recorded on a
      // non-github secondary, which no shape rule covers — is quoted as DATA: a backtick in it would
      // break the span, and a span is what an agent lifts into a shell line (Gate 2 E-M5).
      `tracker's ${st.repo ? (usesGhIssueList(st) ? `repo (\`${st.repo}\`)` : `repo ${JSON.stringify(st.repo)}`) : `project (\`${st.projectKey}\`)`} transitions to`,
      "`status: \"archived\"`, close/transition the linked issue here too, using your own",
      "tooling — check its current state first so a re-run does not error on an already-closed",
      "issue.",
    );
  }
  // The reminder points the agent at "the writeback steps above", so it may only be emitted
  // where those steps ARE above it. The test it replaced fired for ANY github-issues primary,
  // including one with no `repo` — a block whose only inward instruction was the reminder's own
  // reference to instructions it did not contain. This is one of exactly two deliberate
  // emitted-output changes on the un-upgraded path, and it is a repair of a dangling pointer.
  if (anyInwardProcedureEmittable(tracker, secondaryTrackers)) {
    // "(the writeback steps above)" only where the block HOLDS one: the outward section's transition
    // step or a secondary's completion writeback. An inward-only primary with no secondary emits
    // neither, and pointing at absent steps is the dangling reference this reminder was gated for.
    const writebackAbove = (tracker && tracker.system && outwardApplies(tracker)) ||
      (Array.isArray(secondaryTrackers) && secondaryTrackers.some(secondaryInwardProcedureEmittable));
    lines.push(
      "",
      "## Sync after completing tracker-linked work",
      "",
      ...(writebackAbove
        ? ["After you close/transition a tracker-linked issue as part of completing an epic (the",
          `writeback steps above), immediately re-sync with your tracker(s) — run \`${pmCmd(platform, "sync")}\` — to pull`]
        : ["After you finish an epic linked to an item here, immediately re-sync with your tracker(s) —",
          `run \`${pmCmd(platform, "sync")}\` — to pull`]),
      "in anything new that appeared while you were heads-down. You're already doing tracker I/O",
      "for this epic, so this is the cheapest moment to catch it; this applies whether you have one",
      "tracker or several (primary + secondary) configured.",
    );
  }
  // The refresh gate — instruction, always, whether or not any tracker is configured. It keys on
  // PROVENANCE, so it has something to say for every epic: the tracker-linked case records a
  // verdict, the local-origin case records nothing at all.
  // The boards pointer (project-boards): default ON, so a caller that passes nothing gets it. It sits after the Feedback and tracker
  // sections and BEFORE the closing one on purpose: the sections the byte-pinned fixtures slice up to a neighbour (Spend tracking,
  // Release candidate, Execution profile) never gain it, and it is not the last section, which carries the END marker's bytes into
  // its own overhead figure. Verb-refreshed (`set-boards`), outside CONDITIONAL_SECTIONS.
  if (boardsSection) {
    lines.push("", ...boardsSection.replace(/\{\{pm:([a-z-]+)\}\}/g, (_, name) => pmCmd(platform, name)).split("\n"));
  }
  // The OpenSpec addenda (gh#262): pm's clause for the OpenSpec workflows, carried HERE because `openspec update` rewrites the generated
  // files. Verb-refreshed (init, write-rules, upgrade), outside CONDITIONAL_SECTIONS: its gate is the filesystem (`openspec/` present),
  // not a state.json input. Default empty, so a caller that passes nothing renders the block it always did.
  if (openspecSection) {
    lines.push("", ...openspecSection.split("\n"));
  }
  lines.push(
    "",
    "## Re-read the source before an epic becomes the work",
    "",
    "An epic becoming active is the moment specs or a plan get drawn for it. Before that, re-read",
    "what it is FOR. Which source depends on provenance, never on any tracker's direction:",
    "- The epic has an `externalId` → re-read the LINKED ITEM (body, comments, labels, state), then",
    "  record what you found: `record-tracker-refresh <id> --verdict unchanged|material-change",
    "  --external-updated-at <iso> [--summary \"<what changed>\"]`. The timestamp is the tracker's",
    "  own, never a local clock reading, and recording it clears the obligation.",
    "- The epic has NO `externalId` → re-read its local source: its plan document, or its OpenSpec",
    "  proposal plus its tasks. This one is instruction only — nothing is recorded in state for it,",
    "  and `record-tracker-refresh` refuses such an epic by name rather than accepting a verdict",
    "  about a linked item that does not exist.",
    "An outward-mirrored epic owes the same look as an inward-born one: a linked item accumulates",
    "third-party context regardless of which way it was born. Origin decides only whose ask wins",
    "when the item and a local spec disagree.",
    // openspec-planning-completeness-instruction: the OBLIGATION, deliberately naming NO OpenSpec
    // command. How to check belongs to the installed OpenSpec and moves with its version; baking one
    // invocation into pm's rules is the version-specific coupling this rules block avoids elsewhere.
    "An OpenSpec-lane epic owes one more check before it is treated as ready to apply: confirm its",
    "planning is COMPLETE — every artifact your OpenSpec schema requires exists and they agree with one",
    "another. If any is missing, or one contradicts another, finish the planning first; never start",
    "building against a partial plan. This is an obligation and not a command: pm names no OpenSpec",
    "invocation for it, because how to check belongs to the OpenSpec you have installed.",
  );
  lines.push(RULES_END, "");
  // THE LINE SINK (user-text-never-forges-output): each entry is one line of the block, so a stored
  // tracker system, project, repo or status intent can never begin a line of the rules file — the one
  // channel that reaches every subagent. Emitted commands carry no such value raw: the derived id
  // prefix is slugged, and `gh issue list --repo` needs usesGhIssueList()'s owner/name shape.
  return lines.map(escapeControls).join("\n");
}

/** The managed block's arrangement in a rules file's TEXT (managed-rules-block capability).
 *
 *  Works on LINES, never substrings: a BEGIN marker line is one that, with only its terminator
 *  removed, starts with RULES_BEGIN_PREFIX and ends with `-->`; an END marker line is exactly
 *  RULES_END. A marker string anywhere else — in prose, inline code, after indentation — is ordinary
 *  content. The prefix stays the anchor so a block written by an older version (a different
 *  parenthetical) is still found.
 *
 *  Returns `{kind: "none", lines}`, `{kind: "one", i, j, lines}` (0-based line indexes of the BEGIN
 *  and END lines) or `{kind: "ambiguous", markers, lines}` with every marker's 1-based line number
 *  and kind. `lines` KEEP their terminators, so joining a slice reproduces those bytes exactly.
 *
 *  REFUSE, not heal, for every ambiguous arrangement (design D6): an orphan marker's block could end
 *  anywhere, so a repair must guess which hand-written text is managed; two well-formed pairs have an
 *  unambiguous extent but not an unambiguous intent. Code fences are not parsed: a whole-line marker
 *  inside a fenced example counts, and the outcome is a refusal with line numbers, never a deletion. */
export function rulesBlockArrangement(text) {
  const lines = [];
  let start = 0;
  for (let k = 0; k < text.length; k++) {
    if (text.charCodeAt(k) === 10) { lines.push(text.slice(start, k + 1)); start = k + 1; }
  }
  if (start < text.length) lines.push(text.slice(start));
  const markers = [];
  lines.forEach((line, index) => {
    const bare = line.endsWith("\r\n") ? line.slice(0, -2) : (line.endsWith("\n") ? line.slice(0, -1) : line);
    if (bare.startsWith(RULES_BEGIN_PREFIX) && bare.endsWith("-->")) markers.push({ line: index + 1, kind: "BEGIN", index });
    else if (bare === RULES_END) markers.push({ line: index + 1, kind: "END", index });
  });
  if (markers.length === 0) return { kind: "none", lines };
  if (markers.length === 2 && markers[0].kind === "BEGIN" && markers[1].kind === "END") {
    return { kind: "one", i: markers[0].index, j: markers[1].index, lines };
  }
  return { kind: "ambiguous", markers: markers.map(({ line, kind }) => ({ line, kind })), lines };
}

/** Thrown when a rules file's marker lines are in any arrangement other than none or exactly one
 *  BEGIN followed by one END. conductor.mjs maps it to exit 11 (lib/refusal.mjs) — "a file this verb
 *  depends on is in a state the engine will not guess about; a human fixes the file".
 *
 *  `preflight` says WHERE it was raised, because the truthful sentence about what was written
 *  differs: `init` and `upgrade` detect it before their first write, so nothing was; every other
 *  verb raises it at the block write, after whatever state save it already made. */
export class RulesBlockAmbiguousError extends Error {
  constructor(file, markers, { preflight = false } = {}) {
    super(`the pm rules block in ${file} cannot be located: ${markers.length} marker line(s) in an ambiguous arrangement`);
    this.name = "RulesBlockAmbiguousError";
    this.file = file;
    this.markers = markers;
    this.preflight = preflight;
  }
}

/** The whole refusal as the top-level catch prints it. The fix is a SHELL command — and, since the
 *  gate guard matches Bash, an in-place editor is a recognized write shape, so while a reconcile is
 *  owed this `sed` is blocked as surely as `Edit` is. ACCEPTED: a damaged marker arrangement is not
 *  time-critical and is not the guard's own escape hatch, and the way through is the one the gate
 *  always names — complete the reconcile gate. Stated normatively in the managed-rules-block spec. Lines are deleted highest first, so
 *  each deletion leaves the numbers still to delete unchanged. */
export function rulesBlockAmbiguousMessage(err) {
  const shown = path.relative(engineRoot(), err.file) || path.basename(err.file);
  const L = [
    `conductor: refused to write the pm rules block into ${shown} — its marker lines are not exactly ` +
      "one BEGIN line followed by one END line, so which text is managed cannot be known:",
    ...err.markers.map(m => `  line ${m.line}: ${m.kind}`),
    "  Delete the stray marker line(s) from the shell, highest line number first, e.g.:",
    `    sed -i.bak '<N>d' ${shown}`,
    "  (a whole managed block is safe to delete; hand-written text between markers is yours to keep).",
  ];
  if (err.preflight) {
    L.push("  Nothing was written. After fixing the markers, re-run the command.");
  } else {
    L.push("  The rules file, and every write this command makes after it, were NOT made. After fixing the " +
      "markers, run `write-rules` and then `render` (or /pm:status) to complete it.");
  }
  return L.join("\n") + "\n";
}

/** The refusal BEFORE a first write, for the two verbs whose late refusal would leave a repository
 *  reading as done: `upgrade` stamps `pmVersion` (what the fleet procedure reads as upgraded) and then
 *  renders and back-fills .gitignore after the block write; `init` has the same shape on a fresh
 *  repository. Resolves the target with the platform the verb would use and records nothing. */
export function assertRulesBlockWritable(platform = "claude-code") {
  const target = rulesTarget(platform, engineRoot());
  let existing = "";
  try { existing = fs.readFileSync(target, "utf8"); } catch { return; }
  const arrangement = rulesBlockArrangement(existing);
  if (arrangement.kind === "ambiguous") {
    throw new RulesBlockAmbiguousError(target, arrangement.markers, { preflight: true });
  }
}

/** The heading texts (the text after `## `) of a managed block's lines. A `### ` line is not a heading here. */
function headingsOfLines(lines) {
  const out = new Set();
  for (const l of lines) {
    const m = /^## (.*?)\s*$/.exec(l.replace(/\r?\n$/, ""));
    if (m) out.add(m[1]);
  }
  return out;
}

/** The set of `## ` headings inside the ONE managed rules block ON DISK, as heading texts, or `null` when there
 *  is no block to judge (no file, no markers, or an ambiguous arrangement): the refresh that asks never creates
 *  a block, and never throws on a file the user is mid-way through fixing. It answers for EVERY conditional
 *  section at once (gh-cfdude-pm-248 D4); it replaced the Spend-guard-only reader. */
export function rulesBlockHeadings(platform = "claude-code") {
  let existing;
  try { existing = fs.readFileSync(rulesTarget(platform, engineRoot()), "utf8"); } catch { return null; }
  const arrangement = rulesBlockArrangement(existing);
  if (arrangement.kind !== "one") return null;
  return headingsOfLines(arrangement.lines.slice(arrangement.i, arrangement.j + 1));
}

/** Write (or refresh) the managed rules block into whichever file `platform`'s precedence
 *  chain resolves to (see rulesTarget()) -- NOT always CLAUDE.md. A repo that already has an
 *  AGENTS.md and is driven by Hermes must get the block IN AGENTS.md: Hermes resolves project
 *  context first-match-wins over HERMES.md > AGENTS.md > CLAUDE.md, so writing CLAUDE.md there
 *  would be silently invisible to it. Returns the absolute path written, so callers can report
 *  it; existing callers that ignore the return value are unaffected.
 *
 *  The block is located by whole-line markers (rulesBlockArrangement) and spliced in by slicing
 *  lines — never String.prototype.replace, whose replacement string interprets `$\``, `$&` and `$'`
 *  and copied the file's own prefix into the block when a recorded value contained one. An
 *  ambiguous arrangement throws RulesBlockAmbiguousError before anything is written or reported. */
export function writeRules(platform = "claude-code") {
  const target = rulesTarget(platform, engineRoot());
  const name = path.basename(target);

  let existing = "";
  try { existing = fs.readFileSync(target, "utf8"); } catch { /* target does not exist yet */ }

  const arrangement = rulesBlockArrangement(existing);
  if (arrangement.kind === "ambiguous") throw new RulesBlockAmbiguousError(target, arrangement.markers);

  const block = rulesBlock(currentTracker(), currentReviewMode(), currentSecondaryTrackers(), platform, currentProfileContext(), currentSpendTracking(), currentSpendGuard(), currentRulesUsage(), currentMissionSection(), currentBoardsSection(), currentInitiativesSection(), currentMissionNonGoalsSection(), currentOpenspecAddendaSection());
  let next;
  // What this write says about itself, printed only AFTER the file is written: a write that fails must not
  // have claimed it refreshed the block or announced a section (gh-cfdude-pm-248 Gate 2 M2).
  const said = [];
  if (arrangement.kind === "one") {
    // Refresh in place: every byte before the BEGIN line and after the END line is untouched, and
    // the block takes the BEGIN line's terminator so a CRLF file never becomes mixed.
    const { i, j, lines } = arrangement;
    const body = lines[i].endsWith("\r\n") ? block.split("\n").join("\r\n") : block;
    next = lines.slice(0, i).join("") + body + lines.slice(j + 1).join("");
    said.push(`conductor: refreshed rules block in ${name} (platform: ${platform})\n`);
    // gh-cfdude-pm-248 D5: a conditional section that APPEARS in an existing block is announced, here and not
    // in the dispatch wrapper's refresh, because several verbs call writeRules() themselves and would otherwise
    // find disk and state already agreeing. Only the conditional-sections table is announced: not the pointer,
    // a tracker heading or anything an upgrade adds. A removal prints nothing new. Create and append never
    // reach this branch, so `init` does not list every section.
    const was = headingsOfLines(lines.slice(i, j + 1));
    const now = headingsOfLines(block.split(/(?<=\n)/));
    for (const row of CONDITIONAL_SECTIONS) {
      if (now.has(row.heading) && !was.has(row.heading)) {
        said.push(`conductor: "## ${row.heading}" is now carried by the managed block in ${name} — a session or agent that loaded it earlier does not have it; run \`rules\` to print the block.\n`);
      }
    }
  } else if (existing.trim()) {
    // Append with the file's own line ending: its first terminator, LF when it has none.
    const firstLf = existing.indexOf("\n");
    if (firstLf > 0 && existing[firstLf - 1] === "\r") {
      let end = existing.length;
      while (end > 0 && (existing[end - 1] === "\n" || existing[end - 1] === "\r")) end--;
      next = existing.slice(0, end) + "\r\n\r\n" + block.split("\n").join("\r\n");
    } else {
      next = existing.replace(/\n*$/, "\n\n") + block;
    }
    said.push(`conductor: appended rules block to ${name} (platform: ${platform})\n`);
  } else {
    next = `# ${name}\n\n` + block;
    said.push(`conductor: created ${name} with rules block (platform: ${platform})\n`);
  }
  fs.writeFileSync(target, next);
  for (const line of said) errStream().write(line);
  retireOrphanedRulesBlocks(target);
  return target;
}

/** The INVERSE of writeRules()'s write: when the platform moves, the previous platform's file still
 *  carries a managed block nothing will ever refresh again -- stale instructions an agent may still
 *  read. After the new target is written, every OTHER file named in any platform's chain is searched
 *  for exactly one well-formed block, and that block (only) is removed: every byte outside the marker
 *  lines is kept, the one blank separator writeRules() added before it goes with it, and a file left
 *  holding nothing but pm's own `# <name>` header is deleted. An ambiguous or absent arrangement is
 *  never touched (no guessing, no throw -- the target was already written). The target itself is
 *  never a candidate, so platforms that share a file (hermes -> CLAUDE.md) leave it alone. */
function retireOrphanedRulesBlocks(target) {
  /** The same file under another name: equal realpath (symlink) or equal device+inode (hard link). */
  const sameFile = (a, b) => {
    try {
      if (fs.realpathSync(a) === fs.realpathSync(b)) return true;
      const sa = fs.statSync(a), sb = fs.statSync(b);
      return sa.dev === sb.dev && sa.ino === sb.ino;
    } catch { return false; }
  };
  const root = path.dirname(target);
  const names = [...new Set(Object.values(PLATFORM_RULES_CHAIN).flat())];
  for (const name of names) {
    const file = path.join(root, name);
    if (file === target || sameFile(file, target)) continue;
    let text;
    try { text = fs.readFileSync(file, "utf8"); } catch { continue; }
    const arrangement = rulesBlockArrangement(text);
    if (arrangement.kind !== "one") continue;
    const { i, j, lines } = arrangement;
    const before = lines.slice(0, i);
    if (before.length && before[before.length - 1].trim() === "") before.pop();
    const rest = before.join("") + lines.slice(j + 1).join("");
    const bare = rest.trim();
    if (bare === "" || (bare.startsWith("# ") && bare.slice(2) === name)) fs.unlinkSync(file);
    else fs.writeFileSync(file, rest);
    errStream().write(`conductor: removed the orphaned rules block from ${escapeControls(name)} (platform moved to ${escapeControls(path.basename(target))})\n`);
  }
}

/** The most the `## Initiatives` section may weigh, heading included (release-planning-taxonomy D13). */
export const INITIATIVES_SECTION_MAX_BYTES = 280;
/** The most the `## Mission non-goals` section may weigh, heading included (D29). */
export const MISSION_NON_GOALS_SECTION_MAX_BYTES = 200;

const INITIATIVES_SECTION = [
  "## Initiatives",
  "",
  "Challenge each initiative against the mission, and each off-initiative epic, ONCE: read its recorded reason first and never re-flag one. " +
  "Record the answer with --off-mission-reason or --off-initiative-reason. claude-code epics are exempt.",
].join("\n");

/** The `## Initiatives` section's text for `state`: present while at least one initiative is open, "" otherwise. Pure over the record, read straight
 *  from `state.initiatives` so this module never imports initiative.mjs (which imports this one). A VERB-REFRESHED section: `initiative` rewrites the
 *  block when this text changes, and it is outside CONDITIONAL_SECTIONS. The text carries no record data, so it changes only when the first
 *  initiative opens or the last one ends. */
export function initiativesSectionText(state) {
  const open = (state && Array.isArray(state.initiatives) ? state.initiatives : []).some(i => i && typeof i.id === "string" && i.status !== "ended");
  return open ? INITIATIVES_SECTION : "";
}

/** The `## Mission non-goals` section's text for `state`: the active mission non-goals joined into ONE line, cut with an ellipsis so the whole
 *  section (heading included) stays within MISSION_NON_GOALS_SECTION_MAX_BYTES; "" with none. A VERB-REFRESHED section: `mission` rewrites the
 *  block when this text changes. Kept apart from `## Mission`, whose own 280-byte cap is a 0.55.0 requirement. */
export function missionNonGoalsSectionText(state) {
  const goals = (state && state.mission && Array.isArray(state.mission.nonGoals) ? state.mission.nonGoals : [])
    .filter(g => g && typeof g.text === "string" && !g.removedAt);
  if (!goals.length) return "";
  const bytes = (s) => Buffer.byteLength(s, "utf8");
  const head = "## Mission non-goals\n\nNot doing: ";
  const room = MISSION_NON_GOALS_SECTION_MAX_BYTES - bytes(head);
  let line = escapeControls(goals.map(g => g.text.trim()).join("; "));
  if (bytes(line) > room) {
    const cps = [...line];
    while (cps.length && bytes(cps.join("")) + 3 > room) cps.pop();
    line = cps.join("").trimEnd() + "…";
  }
  return head + line;
}

/** The two sections for the loaded record; "" when state cannot be consulted, like the other readers. */
export function currentInitiativesSection() {
  try { return initiativesSectionText(loadState()); } catch (e) { rethrowUnreadable(e); return ""; }
}
export function currentMissionNonGoalsSection() {
  try { return missionNonGoalsSectionText(loadState()); } catch (e) { rethrowUnreadable(e); return ""; }
}
