// scripts/lib/update-epic.mjs
// The update-epic write-back verb: title/status/priority/links/story mutations on an
// existing epic. One-directional dependencies only.

import {
  EPIC_FLAGS, KNOWN_GATE_NUMBERS, KNOWN_LANES, KNOWN_STATUSES,
  CONTROL_CHARACTER, asCode, epicFlagsFor, escapeControls, isOpenspecLane, orNoRemedy, isFlagToken, nullableEpicFlags, printedId, shellQuote, splitFlagToken, priorityValueError, timestampValueError,
} from "./constants.mjs";
import { activate, movedActiveNotice, owedReconcileNotice } from "./active-pointer.mjs";
import { SUMMARY_FIELDS, lineFieldError, warnSummary } from "./epic-summary.mjs";
import { applyPlanning, planningError, planningFromFlags } from "./epic-planning.mjs";
import { activeNonGoals, addNonGoals, flagValues, nonGoalsError, parseRemoval, removeNonGoal } from "./non-goals.mjs";
import { applyEpicModel, checkRole, parseEpicProfileFlags } from "./execution-profile.mjs";
import { isInitialized, loadState, saveState } from "./state.mjs";
import { reportSave } from "./save-report.mjs";
import { noteEntry, parentError, parseFlags, parseLinkFlags, parseStoryFlags, requireFlagValues, sourceArtifactPathError } from "./add-epic.mjs";
import { render } from "./render.mjs";
import { archiveGate, AGENT_OUTCOMES, deliveredObligations, dispositionInvocation, gateRemedy, gateStaleness, obligationArchiveFlags, obligationRemedy } from "./archive-gate.mjs";
import { deferralAssertion, isEngineStamped, isStoryDisposed, outcomeOf, storyDisposition, storyDispositionError } from "./disposition.mjs";
import { isArchived, SPEC_DELTAS_SCOPE, specDeltasScopeBase } from "./epic-progress.mjs";
import { gate1ActivationRefusal } from "./gate1-guard.mjs";
import { claimArtifacts } from "./source-artifacts.mjs";
import { trackerKeyHolder, trackerKeyRefusal } from "./tracker-dedup.mjs";
import { releaseClaimOfEndedEpic } from "./claim-shape.mjs";
import { holdsOwedReconcileRecord, linkTypeVocabulary, mergeLinks, ownedDetours, storedEpicIdError } from "./links.mjs";
import { isCommitNameShaped, resolveCommits, unresolvedCommitsMessage } from "./git.mjs";
import { die } from "./command-exit.mjs";
import { currentArgv, errStream } from "./invocation.mjs";
import { repoRel } from "./pm-paths.mjs";

// The flags update-epic recognizes, as the registry projects them. Anything else is refused before
// dispatch by the pre-dispatch command-line check (lib/argv-surface.mjs) — an unrecognized flag (e.g. a typo) used to parse, run, and print
// "updated" with nothing actually changed. Kept as an export: conductor-13 pins it to the registry.
//
// A PROJECTION of the shared EPIC_FLAGS registry, never a literal: this list, add-epic's and
// add-many's all have to grow for every flag this release adds, and a literal here is exactly
// the copy that would reject another capability's flag by name. Registering a flag on
// `update-epic` in EPIC_FLAGS is the whole edit; nothing changes in this file.
export const UPDATE_EPIC_FLAGS = epicFlagsFor("update-epic");

/** Which of `shas` are NOT in `state`'s record of epic `id` — read from a state loaded FROM DISK,
 *  never from the in-memory object the command has been mutating.
 *
 *  #140: four `--attribute-commit` invocations reported success and the arrays read `[]`
 *  afterwards. saveState() now verifies its own bytes reached the disk, and that covers every
 *  verb — but this command does not END at saveState(): render() runs afterwards and writes
 *  again (its reconcileArchived() self-heal saves a state it re-loaded). #140's first candidate
 *  mechanism is exactly that shape — "a later engine invocation re-serialising state.json from a
 *  copy read before the attribution" — and a guard inside saveState structurally cannot see a
 *  write that happens after it returns. So the claim this command prints is checked against the
 *  disk at the moment the command makes it, which is the only moment that matters to a caller.
 *
 *  An absent epic or an absent array counts as everything missing: both mean the record does not
 *  hold what the caller was told it holds. */
export function missingAttributions(state, id, shas) {
  const epic = (state.epics || []).find(e => e && e.id === id);
  const held = new Set(Array.isArray(epic && epic.attributedCommits) ? epic.attributedCommits : []);
  return shas.filter(sha => !held.has(sha));
}

/** Which of the requested gate withdrawals did NOT land in `state` — read from a state loaded
 *  FROM DISK after render(), never from the object this command mutated (#140, as for
 *  missingAttributions above). A request `{gate, reason, withdrawnAt}` landed only where the gate
 *  holds NO stored verdict AND a `withdrawnGateReviews` entry for that gate carries that reason
 *  and that timestamp: a verdict still stored, or a withdrawal record missing, is a write the
 *  caller must not be told happened. Returns the gate numbers that did not land. */
export function missingGateWithdrawals(state, id, requested) {
  const epic = (state && Array.isArray(state.epics) ? state.epics : []).find(e => e && e.id === id);
  return requested.filter(r => {
    if (!epic) return true;
    if (epic.gateReview && epic.gateReview[`gate${r.gate}`]) return true;
    const held = Array.isArray(epic.withdrawnGateReviews) ? epic.withdrawnGateReviews : [];
    return !held.some(w => w && Number(w.gate) === Number(r.gate) && w.reason === r.reason &&
      w.withdrawnAt === r.withdrawnAt);
  }).map(r => Number(r.gate));
}

/** The flags the archived-epic regression refusal's printed invocation DROPS from the refused
 *  call's tokens: `--status`, because the invocation archives, and every disposition flag, because
 *  the invocation supplies its own placeholders for them. (The deferral flags and
 *  `--correct-disposition` are refused before this point on a non-archiving call, and are listed
 *  so the rule does not depend on that.)
 *
 *  `--withdraw-gate-review` and `--withdrawal-reason` are deliberately NOT here: they are the change
 *  the refused call was making, and the #175-shaped remedy is exactly "withdraw the verdict AND
 *  record the disposition that implies" in ONE call — dropping them would print an invocation that
 *  archives without the withdrawal the caller asked for. */
const INVOCATION_DROPPED_FLAGS = new Set([
  "status", "outcome", "reason", "carried-to", "correct-disposition",
  "deferral", "declined-deferral", "no-deferrals",
]);

const REENTER_PLACEHOLDER = "<re-enter this value>";


/** The refused call's own tokens, as the printed invocation echoes them. Decided by the same walk
 *  the command-line check (lib/argv-surface.mjs) makes over raw argv, never from parsed flags — parsing loses shape (a
 *  boolean reads `true`, a repeatable flag becomes an array, `--notes=--x` would re-parse as a
 *  flag). A flag-position token is `--name` or `--name=value`; an inline value is carried by its
 *  own token, and a following token is the flag's value only where it is not flag-shaped.
 *  Returns the quoted tokens and the flags whose value has to be re-entered. */
function echoedTokens(tokens) {
  const echoed = [], reenter = [];
  const value = (flag, v) => {
    if (CONTROL_CHARACTER.test(v)) { reenter.push(flag); return REENTER_PLACEHOLDER; }
    return shellQuote(v);
  };
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (!t.startsWith("--")) { echoed.push(value("(positional)", t)); continue; }
    const [name, inline] = splitFlagToken(t);
    const consumesNext = inline === undefined && tokens[i + 1] !== undefined && !isFlagToken(tokens[i + 1]);
    if (INVOCATION_DROPPED_FLAGS.has(name)) { if (consumesNext) i++; continue; }
    if (inline !== undefined) {
      echoed.push(CONTROL_CHARACTER.test(inline)
        ? `${shellQuote(`--${name}=`)}${value(`--${name}`, inline)}` : shellQuote(t));
      continue;
    }
    echoed.push(shellQuote(t));
    if (consumesNext) echoed.push(value(`--${name}`, tokens[++i]));
  }
  return { echoed, reenter };
}

/** The archived-epic regression refusal. Its OWN message, never the archive gate's: every gate
 *  refusal opens "cannot archive", and its remedies name `--carried-to`/`--outcome`/`--reason`,
 *  which a non-archiving call silently drops — quoting them would send the caller round the same
 *  refusal. So no line but the printed invocation names those flags, and the invocation is the
 *  only line beginning `  update-epic `. User-supplied values (story titles) are JSON-quoted, and
 *  a finding's control characters escaped, so no value can start a line of its own. */
/** Would writing `next` over the stored `snapshot` break an obligation an archived `delivered`
 *  record meets? Returns the broken obligations — `deliveredObligations()`'s own `{kind, …}` entries
 *  (`gate2`, `handoff`), empty for "no refusal". `status` is the call's RAW `--status` value
 *  (undefined when absent).
 *
 *  WHEN, every half read from `snapshot`, never from `next`:
 *    - the stored outcome is `delivered`;
 *    - the call does not archive (`str(status) !== "archived"` — that case is the archive gate's);
 *    - the record will be archived when the call returns: EITHER its change directory is archived on
 *      disk (render()'s heal re-archives it whatever status the call writes) OR it is stored
 *      `archived` and the call carries no `--status` at all (`status === undefined`, deliberately
 *      the raw test and not `str()`).
 *  PER OBLIGATION, and only a REGRESSION counts: an obligation the stored record already fails is
 *  no ground for refusal.
 *
 *  Two callers, and the reason it is one function: `update-epic`'s refusal below, and the commit
 *  hook, which asks it before printing `update-epic <id> --withdraw-commit` for an amended commit —
 *  a printed command the engine refuses would be an instruction that does not run. */
export function deliveredRegression(id, snapshot, next, { status } = {}) {
  const asString = (v) => (typeof v === "string" ? v : undefined);
  if (outcomeOf(snapshot) !== "delivered" || asString(status) === "archived") return [];
  // The RECORD AS IT WILL BE WRITTEN: the heal re-archives it only if the one resolver matches that
  // record, and the date rule binds a live one (sync-registers-ids-add-epic-refuses).
  if (!(isArchived({ ...next, id }) || (snapshot.status === "archived" && status === undefined))) return [];
  const carriedToOf = (e) => (e.disposition && e.disposition.carriedTo) || undefined;
  const before = deliveredObligations(snapshot, { carriedTo: carriedToOf(snapshot) });
  const after = deliveredObligations(next, { carriedTo: carriedToOf(next) });
  return after.filter(o => !before.some(b => b.kind === o.kind));
}

/** THE ONE SIMULATION of `--withdraw-commit`'s removal (Gate 2 G2-I2). Two callers: `update-epic`
 *  below, which writes what it returns, and the commit hook, which asks deliveredRegression() about
 *  the record it would leave before printing the command — so the hook's "would this be refused?"
 *  can never drift from the refusal itself.
 *
 *  ONE OCCURRENCE PER REQUEST, and the LAST one. The array does not de-duplicate, so a commit can
 *  appear twice; removing the last match means the record's tail moves only when the tail itself
 *  is what you withdrew. Matched by COMMIT IDENTITY first (a full hash withdraws the short entry
 *  of the same commit), then by exact spelling (a value that does not resolve still withdraws the
 *  entry written exactly that way). `removed` carries the ENTRY REMOVED, not the value typed — that
 *  entry is what the record held.
 *
 *  STORED entries resolve by identity only when they are SHAPED as a commit name: a legacy `HEAD`
 *  in the record names whatever HEAD was when it was typed, and resolving it now would match it
 *  against today's HEAD. Such an entry is matched by its exact spelling alone.
 *
 *  @param withdrawResolved Map from each requested value to the full commit it resolves to (a value
 *         absent from it matches by spelling only). Defaults to resolving `shas` here.
 *  @returns {{remaining: string[], removed: string[], missing: string[]}} */
export function planWithdrawal(attributedCommits, shas, withdrawResolved = resolveCommits(shas).resolved) {
  const remaining = Array.isArray(attributedCommits) ? attributedCommits.slice() : [];
  const storedResolved = resolveCommits(remaining.filter(isCommitNameShaped)).resolved;
  const removed = [], missing = [];
  for (const sha of shas) {
    const full = withdrawResolved.get(sha);
    let at = -1;
    if (full) {
      for (let i = remaining.length - 1; i >= 0; i--) {
        if (storedResolved.get(remaining[i]) === full) { at = i; break; }
      }
    }
    if (at === -1) at = remaining.lastIndexOf(sha);
    if (at === -1) { missing.push(sha); continue; }
    removed.push(remaining[at]);
    remaining.splice(at, 1);
  }
  return { remaining, removed, missing };
}

/** The attribution fields a withdrawal planned by planWithdrawal() leaves on `epic`: the removed
 *  entries out of `attributedCommits` AND appended to `withdrawnCommits`. Removing alone is not the
 *  record — an emptied array then reads `none-attributed` instead of `attribution-withdrawn`. */
export function withdrawnRecord(epic, { remaining, removed }, reason, withdrawnAt) {
  return {
    attributedCommits: remaining,
    withdrawnCommits: (Array.isArray(epic.withdrawnCommits) ? epic.withdrawnCommits : [])
      .concat(removed.map(sha => ({ sha, reason, withdrawnAt }))),
  };
}

function regressionRefusal({ id, snapshot, next, broken, argv, status }) {
  const quoted = (v) => escapeControls(JSON.stringify(String(v ?? "")));
  const findings = broken.map(o => {
    // `items` is shaped BY KIND: the handoff's are stories (rendered exactly as before), and a
    // withdrawn Gate 2's is its withdrawal reason.
    const named = !o.items.length ? ""
      : o.kind === "gate2"
        ? ` (${o.items.map(i => `withdrawal reason ${quoted(i.reason)}`).join(", ")})`
        : ` (${o.items.map(i => `story ${i.n} ${quoted(i.title)}`).join(", ")})`;
    return `  broken: the ${o.kind === "gate2" ? "Gate 2" : "handoff"} demand — ${escapeControls(o.detail)}${named}\n`;
  }).join("");
  // THE REMEDY LINES, BEFORE THE INVOCATION (emitted-instructions: a remedy the engine will refuse
  // must not be printed as the way out). Each broken obligation's lines come from
  // DELIVERED_OBLIGATIONS — rendered once, read the same at every site naming that obligation — and
  // are introduced by prose and set in code spans, so the invocation stays the ONLY line beginning
  // `  update-epic `. They are computed on the record the edit would LEAVE (`next`): that is the
  // record whose obligation must be met again.
  const remedyLines = broken.flatMap(o => obligationRemedy(next, o));
  const twoStep = broken.some(o => o.variant === "gate2-attribution-withdrawn");
  const remedies = !remedyLines.length ? ""
    : (twoStep
      ? "  Meet it first. Run BOTH lines, in this order, before retrying — running only the re-record lets " +
        "the withdrawal through with `delivered` attributing no commits, and attributing first is refused " +
        "because the recorded Gate 2 head does not reach the new commit:\n"
      : "  Meet it first, then retry this command:\n") +
      remedyLines.map(l => `    - ${asCode(l)}\n`).join("");
  const { echoed, reenter } = echoedTokens(argv);
  // A checkbox source's open tasks have no command of their own (no verb ticks a checkbox), so the
  // handoff travels ON the invocation, computed like the remedies on the record the edit leaves
  // (Gate 2 R-I1: without it the invocation, filled with `delivered`, is refused "task(s) outstanding").
  const carry = broken.flatMap(o => obligationArchiveFlags(next, o));
  const invocation = dispositionInvocation(snapshot, {
    carry,
    echoed,
    correction: !isEngineStamped(snapshot.disposition),
    deferrals: snapshot.deferralAssertion ? "asserted" : "placeholder",
    // The stored `delivered` was considered; this refusal exists so the edit can be made without
    // losing it, so the invocation keeps offering it (epic-disposition: the one excepted rendering).
    keepDelivered: true,
  });
  return `conductor: this update to '${escapeControls(id)}' would break an obligation its archived 'delivered' ` +
    "record met, so nothing was written.\n" + findings + remedies +
    (status !== undefined
      ? `  --status ${status} is dropped from the printed invocation, because the change directory ` +
        "archived on disk re-archives the epic whatever status this call writes.\n"
      : "") +
    (reenter.length
      ? `  The ${[...new Set(reenter)].join(", ")} value${reenter.length === 1 ? "" : "s"} carried a newline or ` +
        `another control character and ${reenter.length === 1 ? "is" : "are"} not echoed: re-enter ` +
        `${reenter.length === 1 ? "it" : "them"} where the invocation shows ${REENTER_PLACEHOLDER}.\n`
      : "") +
    (carry.length
      ? "  Its open tasks have no command of their own: tick them in the task source, or keep the handoff " +
        "the invocation carries, naming the epic they moved to and which tasks moved. That handoff goes only " +
        "with `delivered`: for any other outcome, remove it from the invocation and give that outcome's reason " +
        "instead, since work that was not delivered was not carried anywhere.\n"
      : "") +
    `  ${remedies ? "Or, once it is met, record" : "To make this change, record"} the disposition it implies. ` +
    "The invocation runs the full archive gate on the record it leaves:\n" +
    `  ${invocation}\n`;
}

/** Update an EXISTING epic's title/externalId/externalUrl/parent/status/priority/links.
 *  The id is POSITIONAL (parseFlags skips non-`--` tokens). Closes the tracker
 *  sync loop: after the agent creates an issue it records the key here.
 *
 *  --link APPENDS. A link's IDENTITY is its type and its target; the reason is the part a reader
 *  acts on and is NOT part of that identity, so re-supplying an already-recorded (type, target)
 *  UPDATES that entry's reason in place rather than adding a second entry — two relationships of
 *  the same type between the same pair of epics are one relationship. It used to REPLACE the
 *  array wholesale, which made recording a second relationship silently discard the first.
 *  To empty the array, say so with --clear-links; the two are combinable in ONE invocation, so
 *  the documented repair of a malformed link stays a single atomic write.
 *
 *  --clear <flag> is the GENERIC unset, one flag for every field the registry declares nullable
 *  (`nullable: true` in EPIC_FLAGS). It names fields by their FLAG spelling, never their state
 *  key. `links` is deliberately refused by it and points at --clear-links. */
export function updateEpic() {
  if (!isInitialized()) { die("conductor: run /pm:init first\n"); }
  const argv = currentArgv().slice(3);
  const id = argv[0] && !argv[0].startsWith("--") ? argv[0] : undefined;
  // #71: `update-epic --id my-epic --priority P1` is the mistake everyone makes, because every
  // OTHER epic-writing command takes `--id`. This one's id is POSITIONAL and stays that way. The
  // DIAGNOSIS of that mistake — name the flag, show the positional form, rewrite the line the caller
  // meant — now lives in the pre-dispatch command-line check (lib/argv-surface.mjs), generalised to every verb whose first positional is an epic id,
  // so it never reaches this line. What stays here is the OTHER, distinct diagnosis: no id at all.
  if (!id) {
    errStream().write("conductor: update-epic requires an epic id as its first POSITIONAL argument\n");
    die(`usage: conductor.mjs update-epic <id> [--title T] [--external-id X] [--external-url U] [--parent P] [--status S] [--priority P] [--lane openspec|superpowers|claude-code|decision|external] [--plan <path>] [--spec <path>] [--link \"<${linkTypeVocabulary()}>:<epic>[:<reason>]\"] [--clear-links] [--clear <field>] [--review-mode off|standard|thorough] [--verbosity quiet|verbose] [--model <role>=<model>[:<effort>]] [--clear-model <role>] [--add-story \"<title>\"] [--story <n> --done|--wont-do "<reason>"] [--story <n> --correct-disposition \"<why the recorded one was wrong>\"] [--attribute-commit <sha>] [--withdraw-commit <sha> --withdrawal-reason \"<why>\"] [--withdraw-gate-review 1|2 --withdrawal-reason \"<why>\"] [--outcome ${AGENT_OUTCOMES.join("|")}] [--reason \"<why>\"] [--correct-disposition \"<why the recorded one was wrong>\"] [--carried-to <epicId>] [--deferral \"<epicId>:<section>\" (or ::)] [--declined-deferral \"<what>::<why not>\"] [--no-deferrals] [--description D] [--spec-deltas-waived \"<why the archived deltas were deliberately not applied>\"] [--gate1-waived \"<why Gate 1 does not apply before activating>\"] [--notes \"<text>\"] [--external-updated-at <iso>]\n`);
  }
  // Undeclared flags were refused before dispatch by the pre-dispatch command-line check (lib/argv-surface.mjs).
  const f = parseFlags(argv.slice(1));
  // #149 — every value-bearing flag this command accepts must carry a usable value, read from
  // the shared registry. It replaces the per-flag checks this command had grown for `--plan`,
  // `--spec`, `--description` and `--notes` — four of the value-bearing flags it accepts;
  // `--outcome`, `--reason`, `--carried-to`, `--base-sha` and the rest were never checked here
  // at all. Before loadState(), so a refusal can leave no partial write.
  requireFlagValues("update-epic", f);
  const str = (v) => (typeof v === "string" ? v : undefined);
  // gate-verdict-withdrawal's refusals 1-4, all BEFORE loadState(): none needs the record, and a
  // refusal must leave no partial write. The ORDER is normative where it matters — refusals 5 and
  // 6 below are evaluated only for gate values that passed 3 and 4 (gate `3` has no stored entry,
  // so it would otherwise also read as "nothing to withdraw").
  //   1. The reason flag alone: it passed, was never read, and wrote nothing — #79's shape. An
  //      explicit companion refusal, as `--done requires --story <n>` is, because `requires` on
  //      the row drives only the missing-VALUE error.
  // Taken EXACTLY as given, never trimmed: refusal 3 must judge the same value the write uses. A
  // trimmed check over a raw write accepted " 2", keyed the delete `gate 2`, left the verdict stored
  // and saved an entry-less withdrawal (Gate 2). `record-gate-review --gate " 2"` refuses likewise.
  const withdrawnGates = f["withdraw-gate-review"] === undefined
    ? [] : [].concat(f["withdraw-gate-review"]).filter(v => typeof v === "string");
  if (f["withdrawal-reason"] !== undefined && f["withdraw-gate-review"] === undefined &&
      f["withdraw-commit"] === undefined) {
    die(
      "conductor: --withdrawal-reason requires --withdraw-gate-review <1|2> or --withdraw-commit " +
      "<sha> — it is the reason FOR a withdrawal, and on its own it records nothing. Nothing was written.\n");
  }
  if (withdrawnGates.length) {
    //   2. No reason. Named `--withdrawal-reason`: `--reason` is the disposition's (0.38.0 I1).
    if (!str(f["withdrawal-reason"])) {
      die(
        `conductor: --withdraw-gate-review requires --withdrawal-reason "<why>" — a verdict taken ` +
        "back without its reason is indistinguishable from one erased. (--reason is the " +
        "DISPOSITION's, and is not reused here.) Nothing was written.\n");
    }
    //   3. A gate the vocabulary does not hold.
    const unknownGate = withdrawnGates.find(g => !KNOWN_GATE_NUMBERS.includes(g));
    if (unknownGate !== undefined) {
      die(
        `conductor: --withdraw-gate-review must be one of ${KNOWN_GATE_NUMBERS.join("|")} ` +
        `(got ${escapeControls(JSON.stringify(unknownGate))}). Nothing was written.\n`);
    }
    //   4. The same gate twice — a second withdrawal of an entry the first already moved.
    const twice = withdrawnGates.find((g, i) => withdrawnGates.indexOf(g) !== i);
    if (twice !== undefined) {
      die(
        `conductor: Gate ${twice} is given twice to --withdraw-gate-review in one invocation — ` +
        "each gate's verdict can be withdrawn once. Nothing was written.\n");
    }
  }
  // --attribute-commit <sha>: RESOLVED HERE, before loadState(), so a value that is not a commit
  // refuses the whole invocation with nothing written (gates-bind-to-verified-evidence Decision 7).
  // It used to be appended exactly as typed: `not-a-commit` read `unverifiable` and let a refused
  // archive through, and `HEAD` named a different commit every time the record was read. The
  // stored value is the FULL object name the typed one resolved to at this moment.
  const attributedTyped = f["attribute-commit"] === undefined
    ? [] : [].concat(f["attribute-commit"]).filter(v => typeof v === "string" && v.trim()).map(v => v.trim());
  if (f["attribute-commit"] !== undefined && !attributedTyped.length) {
    die("conductor: --attribute-commit requires a commit sha\n");
  }
  let attributed = [];
  // What THIS call appended, after the once-only rule at the write site (gh#237). `attributed` stays
  // index-aligned with `attributedTyped`, which the withdraw/attribute contradiction check reads.
  const attributedWritten = [];
  if (attributedTyped.length) {
    const { resolved, unresolved } = resolveCommits(attributedTyped);
    if (unresolved.length) { die(unresolvedCommitsMessage(unresolved, "--attribute-commit")); }
    attributed = attributedTyped.map(v => resolved.get(v));
  }
  // --withdraw-commit <sha>: resolved here too, for IDENTITY only (Decision 8). A value that does
  // not resolve is NOT refused — a legacy entry that no longer resolves (`not-a-commit`, a commit
  // this clone lost) must stay withdrawable by its exact spelling, or the one correction for a bad
  // record would be unreachable for exactly the records that need it.
  const withdrawTyped = f["withdraw-commit"] === undefined
    ? [] : [].concat(f["withdraw-commit"]).filter(v => typeof v === "string");
  const withdrawResolved = withdrawTyped.length ? resolveCommits(withdrawTyped).resolved : new Map();
  const state = loadState();
  const epic = state.epics.find(e => e.id === id);
  if (!epic) { die(`conductor: epic '${escapeControls(id)}' not found\n`); }
  // The record as it stood BEFORE this invocation, taken before any mutation. The archived-epic
  // regression check below compares the obligations on it with those on the record the call
  // leaves, and reads its trigger from it — `--status` overwrites `epic.status` long before then.
  const snapshot = structuredClone(epic);

  // gate-verdict-withdrawal's refusals 5 and 6, over gates that passed 1-4 above. DISJOINT by
  // definition: 5 is an ABSENT entry, 6 a PRESENT one with one particular verdict.
  for (const g of withdrawnGates) {
    const stored = epic.gateReview && epic.gateReview[`gate${g}`];
    //   5. Nothing to withdraw. Keeps the flag from becoming a general "reset the gate" lever.
    if (!stored) {
      die(
        `conductor: '${escapeControls(id)}' holds no Gate ${g} verdict to withdraw — withdrawal takes back a ` +
        "recorded verdict, and there is none. Nothing was written.\n");
    }
    //   6. An `ungated` stamp. Keyed on the VERDICT, the test ungatedArchives() uses, and never
    //      on `recordedBy` (conductor-13 forbids a lib module reading it off an epic). The stamp is
    //      the engine's record that NO review happened: recording it as a review taken back would
    //      be false, and would relabel "never reviewed" as "withdrawn" on every surface.
    if (stored.verdict === "ungated") {
      die(
        `conductor: Gate ${g} of '${escapeControls(id)}' is an \`ungated\` entry — the engine's record that no review ` +
        "happened, not a review that can be taken back. An ungated entry is cleared by recording a " +
        `real verdict, with that gate's evidence: ${asCode(gateRemedy(id, g))}. Nothing was written.\n`);
    }
  }

  const parent = str(f.parent);
  if (parent !== undefined) {
    const perr = parentError(state.epics, id, parent);
    if (perr) { die(`conductor: ${perr}\n`); }
  }
  const status = str(f.status);
  if (status !== undefined && !KNOWN_STATUSES.includes(status)) {
    die(`conductor: --status must be one of ${KNOWN_STATUSES.join("|")}\n`);
  }
  // The Gate 1 activation guard (openspec-gate1-guard-on-apply). Only a TRANSITION to active: an epic already
  // active is not entering anything (a `--notes` on it must not re-litigate). The waiver is read from THIS call
  // first, so `--status active --gate1-waived "<why>"` is one call; `--clear gate1-waived` in the same call
  // removes the stored one before the check.
  const gate1WaivedFlag = str(f["gate1-waived"]);
  // Judged against the lane THIS call sets (`--lane openspec --gate1-waived …` on an epic in another lane
  // is the call that makes it an openspec epic), not the lane it is leaving.
  const effectiveLane = str(f.lane) !== undefined ? str(f.lane) : epic.lane;
  if (gate1WaivedFlag !== undefined && !isOpenspecLane({ lane: effectiveLane })) {
    die(`conductor: --gate1-waived applies only to an openspec-lane epic; '${escapeControls(id)}' is not one, so there is no Gate 1 to waive. Nothing was written.\n`);
  }
  if (status === "active" && snapshot.status !== "active") {
    const clearsWaiver = [].concat(f.clear === undefined ? [] : f.clear).includes("gate1-waived");
    // The artifact paths too: `--spec openspec/changes/<name>/… --status active` names the epic's change in
    // THIS call (gh#200), and `--clear spec|plan` removes the link before the check.
    const clears = [].concat(f.clear === undefined ? [] : f.clear);
    const candidate = { ...snapshot, lane: effectiveLane,
      gate1Waived: gate1WaivedFlag !== undefined ? gate1WaivedFlag : (clearsWaiver ? undefined : snapshot.gate1Waived),
      planPath: str(f.plan) !== undefined ? str(f.plan) : (clears.includes("plan") ? undefined : snapshot.planPath),
      specPath: str(f.spec) !== undefined ? str(f.spec) : (clears.includes("spec") ? undefined : snapshot.specPath) };
    const refusal = gate1ActivationRefusal(candidate);
    if (refusal) die(`conductor: ${refusal}\n`);
  }
  // The same vocabulary and timestamp checks add-epic and add-many make, from the same helpers.
  if (str(f.priority) !== undefined && priorityValueError(str(f.priority))) {
    die(`conductor: ${escapeControls(priorityValueError(str(f.priority)))}\n`);
  }
  if (str(f["external-updated-at"]) !== undefined && timestampValueError(str(f["external-updated-at"]))) {
    die(`conductor: ${escapeControls(timestampValueError(str(f["external-updated-at"])))}\n`);
  }
  // --lane: re-route an epic in place. Validated against the SAME KNOWN_LANES creation validates
  // against, so a lane addEpic() would refuse cannot arrive through this door instead. Tested on
  // `f.lane !== undefined` rather than on the str() result, so a VALUELESS `--lane` (which
  // parseFlags yields as boolean true) is refused by name rather than dropped by str() into an
  // exit-0-write-nothing — the #79 shape.
  const lane = str(f.lane);
  if (f.lane !== undefined && (lane === undefined || !KNOWN_LANES.includes(lane))) {
    die(`conductor: --lane must be one of ${KNOWN_LANES.join("|")}\n`);
  }
  // --plan / --spec: attach (or repoint) the plan, and the DESIGN DOCUMENT an epic's work was
  // drawn from (#92). Written by their own explicit lines because the EPIC_FLAGS row makes this
  // command ACCEPT the flag and nothing in the registry copies a value onto a key — registering
  // a row and stopping there is the exit-0-write-nothing shape of #79. Their valueless refusals
  // moved to requireFlagValues() above, which covers every flag rather than these two.
  const planPath = str(f.plan);
  const specPath = str(f.spec);
  // gh#232: a directory or trailing-slash value is refused by name; both flags, same rule, add-epic's too.
  for (const [flag, value] of [["plan", planPath], ["spec", specPath]]) {
    const bad = value === undefined ? null : sourceArtifactPathError(flag, value);
    if (bad) die(`conductor: ${escapeControls(bad)}\n`);
  }
  // Clearing the links is a NAMED flag, and the valueless `--link` that used to do it by
  // accident is refused. `--link` is repeatable, so `--link` with nothing after it parses as
  // `[true]`; parseLinkFlags filters non-strings away and yields `[]`, which then REPLACED the
  // array — a wipe that looks exactly like a typo and reports "updated". Both spellings now say
  // what they mean, and the refusal names the one that clears.
  //
  // THE MUTUAL EXCLUSION IS GONE, deliberately. Replacement is the documented repair for a
  // malformed link, and under APPEND that repair is exactly "clear, then supply the corrected
  // set". Keeping them exclusive would make it two writes with a zero-link window between them,
  // and a rejection on the second would leave the epic with no links at all.
  let clearedLinks = false;
  let suppliedLinks;
  if (f["clear-links"] !== undefined) {
    if (f["clear-links"] !== true) {
      die("conductor: --clear-links takes no value\n");
    }
    clearedLinks = true;
    // REFUSED on an epic owing a reconcile that holds the link the verdict must be recorded against
    // (gates-bind-to-verified-evidence Decision 5) — including the one-write clear-and-re-supply
    // repair: re-supplying a link writes a false arming record, so the obligation would be left
    // with nothing a verdict could answer. The repair is ordered, not lost: verdict first.
    if (holdsOwedReconcileRecord(epic)) {
      const owed = ownedDetours(epic);
      die(
        `conductor: --clear-links on '${escapeControls(id)}' is refused — '${escapeControls(id)}' owes a reconcile and its links hold the ` +
        "record that verdict must be written against" +
        (owed.length ? ` (owed against ${owed.map(d => `'${escapeControls(d)}'`).join(", ")})` : "") +
        `. Record it first: ${orNoRemedy(() => `\`record-reconcile ${printedId(id)} --detour <detourId> --verdict valid|invalidated\``)}` +
        " (or /pm:upgrade first if a link predates 0.44.0), then clear. Nothing was written.\n");
    }
  }
  if (f.link !== undefined) {
    // The "--link requires a value, and --clear-links is the one that empties" refusal that
    // stood here now lives on the `--link` ROW in EPIC_FLAGS, as its `requires` phrase, and
    // fires from requireFlagValues() above. Same words, and now on `add-epic` too — which
    // accepted a valueless `--link`, filtered it to `[]` and created the epic. Keeping a second
    // copy here would be unreachable code asserting a rule the registry already carries.
    try {
      suppliedLinks = parseLinkFlags(f.link, new Set(state.epics.map(e => e.id)),
        { owingEpic: holdsOwedReconcileRecord(epic) ? id : undefined });
    } catch (e) {
      die(`conductor: ${e.message}\n`);
    }
  }

  // `--clear <field>` — the GENERIC unset. Repeatable, and it names fields by their FLAG
  // spelling: `--clear plan`, never `--clear planPath`. The accepted set and the message that
  // enumerates it are both read from the registry HERE, at the moment of the refusal, so a row
  // that gains `nullable: true` becomes clearable without an edit to this file — and a literal
  // list here would be the stale hand-typed enumeration this release already measured once.
  const nullableRows = nullableEpicFlags("update-epic");
  const clearedFlags = [].concat(f.clear === undefined ? [] : f.clear)
    .filter(v => typeof v === "string").map(v => v.trim().replace(/^--/, ""));
  const clearedRows = [];
  for (const name of clearedFlags) {
    const nullableRow = nullableRows.find(r => r.flag === name);
    if (nullableRow) { clearedRows.push(nullableRow); continue; }
    // A SET-ONLY field is refused with the registry's OWN reason rather than a generic "not
    // clearable" — the reason is declared beside the marker precisely so it reaches a reader.
    const declared = EPIC_FLAGS.find(r => r.flag === name && r.commands.includes("update-epic"));
    if (declared && declared.setOnly) {
      die(
        `conductor: --clear ${escapeControls(name)}: '${escapeControls(name)}' is deliberately set-only — ${declared.setOnly}. ` +
        "Nothing was written.\n");
    }
    die(
      `conductor: --clear ${escapeControls(name)}: '${escapeControls(name)}' is not a field this command can unset. ` +
      `Clearable fields: ${nullableRows.map(r => `${r.flag} (${r.key})`).join(", ")}. ` +
      "Name the FLAG, not the state key — they are two namespaces. Nothing was written.\n");
  }
  // Setting and clearing ONE field in one invocation is contradictory, and silently letting one
  // win would make the record depend on the order this function happens to write in. Scoped to
  // the cleared FLAG's own spelling, so it can never catch `--clear-links --link`, which is a
  // different flag and is the required atomic repair.
  const contradictory = clearedFlags.filter(n => f[n] !== undefined);
  if (contradictory.length) {
    die(
      `conductor: --clear ${contradictory.join(", --clear ")} contradicts ` +
      `--${contradictory.join(", --")} in the same invocation — set the field or unset it, ` +
      "not both. Nothing was written.\n");
  }

  // One tracker item, one epic (tracker-item-dedup-bypassed). Fires only when this invocation SETS
  // a dedup key: an unrelated write to an epic that already shares its URL with another (a state
  // file written before this guard) must still go through, and `--clear external-url` — the
  // inverse, and the way a URL is FREED — is never refused, even when the now URL-less epic meets
  // another on the externalId fallback. The candidate is the record as it will stand after this
  // write, compared against every OTHER epic, so re-stating an epic's own URL is not a collision.
  // Trimmed, as add-epic and add-many trim it (see addEpic); blank-after-trim was refused already.
  const setUrl = str(f["external-url"]) === undefined ? undefined : str(f["external-url"]).trim();
  const setExternalId = str(f["external-id"]);
  if (setUrl !== undefined || setExternalId !== undefined) {
    const clearedKeys = new Set(clearedRows.map(r => r.key));
    const after = (supplied, key) =>
      supplied !== undefined ? supplied : (clearedKeys.has(key) ? undefined : epic[key]);
    const candidate = { externalUrl: after(setUrl, "externalUrl"), externalId: after(setExternalId, "externalId") };
    const hit = trackerKeyHolder(state.epics.filter(e => e !== epic), candidate);
    if (hit) { die(`conductor: ${trackerKeyRefusal(hit, candidate)}\n`); }
  }

  // The epic layer of the execution profile: --review-mode, --verbosity and the repeatable --model.
  // --review-mode used to be ESCALATE-ONLY and refused a value below the repo dial; that guard is
  // gone by decision (execution-profile-layered-settings D3). Nothing here compares against the
  // project or lane layer: the epic's own value wins wherever it sits, and `profile --epic` names
  // the layer and the value it overrides.
  const profileFlags = parseEpicProfileFlags(f);
  if (!profileFlags.ok) die(`conductor: ${profileFlags.message}\n`);
  const { review: reviewMode, verbosity, model: modelPairs } = profileFlags;
  // `--clear-model <role>`: the one-role inverse of `--model`. Validated with the same role list, and
  // refused against a --model naming that role in the same call (set and unset of one field).
  const clearModelRoles = [].concat(f["clear-model"] === undefined ? [] : f["clear-model"])
    .filter(v => typeof v === "string");
  for (const role of clearModelRoles) {
    const r = checkRole(role);
    if (!r.ok) die(`conductor: --clear-model: ${r.message}\n`);
    if (modelPairs && modelPairs[role]) {
      die(`conductor: --clear-model ${role} contradicts --model ${role}=… in the same invocation — set the role or unset it, not both. Nothing was written.\n`);
    }
  }

  // The valueless --description / --notes loop that stood here is requireFlagValues()' job now.
  const description = str(f.description);
  // project-boards: the one-line fields. Validated HERE, before any write, so a refusal writes nothing.
  const lineFields = {};
  for (const field of SUMMARY_FIELDS) {
    const v = str(f[field.flag]);
    if (v === undefined) continue;
    const err = lineFieldError(field, v);
    if (err) die(`conductor: ${escapeControls(err)}. Nothing was written.\n`);
    lineFields[field.key] = v;
  }
  // release-planning-taxonomy: non-goals. Every value is checked HERE, before any write: one bad value refuses the whole invocation.
  const addedNonGoals = flagValues(f["add-non-goal"]);
  {
    const err = nonGoalsError(addedNonGoals);
    if (err) die(`conductor: ${escapeControls(err)}. Nothing was written.\n`);
  }
  let nonGoalRemoval = null;
  if (f["remove-non-goal"] !== undefined) {
    if (Array.isArray(f["remove-non-goal"]) && f["remove-non-goal"].length > 1) {
      die("conductor: --remove-non-goal is not repeatable: one reason, one record. Nothing was written.\n");
    }
    nonGoalRemoval = parseRemoval([].concat(f["remove-non-goal"]).filter(v => typeof v === "string").pop(), "remove-non-goal");
    if (nonGoalRemoval.error) die(`conductor: ${escapeControls(nonGoalRemoval.error)}. Nothing was written.\n`);
    if (!activeNonGoals(epic).some(g => g.id === nonGoalRemoval.id)) {
      die(`conductor: --remove-non-goal names '${escapeControls(nonGoalRemoval.id)}', which is not an active non-goal of '${escapeControls(id)}'. Nothing was written.\n`);
    }
  }
  // release-planning-taxonomy: the planning fields, validated against the record before any write.
  const planning = planningFromFlags(f);
  {
    const err = planningError(state, planning, epic);
    if (err) die(`conductor: ${escapeControls(err)}. Nothing was written.\n`);
  }
  const note = str(f.notes);
  // spec-sync-waive-for-skip-specs: the reason a delivered change's archived spec deltas were deliberately
  // not applied. Blank is refused by requireFlagValues() above; `--clear spec-deltas-waived` is the inverse.
  const specDeltasWaived = str(f["spec-deltas-waived"]);
  // A waiver only means something to an epic the spec-deltas check reads. Anywhere else it would be a
  // stored claim that no surface evaluates, so it is refused here, naming the scope.
  if (specDeltasWaived !== undefined && !specDeltasScopeBase(snapshot)) {
    die(`conductor: --spec-deltas-waived applies only to ${SPEC_DELTAS_SCOPE}; '${escapeControls(id)}' is not in that scope, so there is nothing to waive. Nothing was written.\n`);
  }

  // --add-story "<title>" appends { title, done: false } to the epic's inline stories[]
  // (creating the array if this is its first inline story) -- closes the recurring
  // hand-edit-of-state.json risk (a naive JSON re-escape of an em dash has corrupted the
  // file before). --story <n> --done marks an existing story done; <n> is 1-indexed (the
  // natural reading for a human-facing CLI flag: "--story 1" means the first story).
  // `--add-story` is repeatable as of gh#95, so it arrives as an ARRAY and is parsed by the
  // same helper add-epic uses — one validation rule, not two that drift.
  let addedStories;
  try { addedStories = parseStoryFlags(f["add-story"]); }
  catch (e) { die(`conductor: ${e.message}\n`); }

  // `--story <n>` now takes TWO mutations: `--done` (it shipped) and `--wont-do "<reason>"`
  // (it will not be done, and here is why). The second is the honest key to the archive gate's
  // pre-existing handoff refusal, whose other remedy — the `<!-- pm:lifecycle -->` marker —
  // cannot be applied to an inline story at all, there being no task source to write it in.
  const wontDo = f["wont-do"];
  let storyIndex, storyMutation, storyNote = "";
  // gh#176: the STORY-scoped correction. `--correct-disposition "<why>"` beside `--story <n>` reopens a story
  // whose recorded state (done, or a wont-do) was written against the wrong index. Same shape as the epic-level
  // one: the prior state is KEPT (`stories[n-1].corrections[]`, append-only), never overwritten or deleted.
  let storyCorrection;
  if (f.story !== undefined && f["correct-disposition"] !== undefined) {
    storyCorrection = str(f["correct-disposition"]);
    if (storyCorrection === undefined) {
      die("conductor: --correct-disposition requires a reason saying why the recorded state was wrong — it is kept on the record beside the one it supersedes\n");
    }
    if (f.status === "archived") {
      die("conductor: --story <n> --correct-disposition corrects a STORY; it cannot be combined with --status archived, which would read the same flag as the epic's correction. Correct the story first, then archive. Nothing was written.\n");
    }
  }
  if (f.story !== undefined) {
    const asked = [f.done === true ? "done" : null, wontDo !== undefined ? "wont-do" : null].filter(Boolean);
    if (asked.length === 0 && storyCorrection === undefined) {
      die("conductor: --story <n> requires a mutation — --done (it shipped) or --wont-do \"<reason>\" (it will not be done, and why), or --correct-disposition \"<why>\" to undo a wrong one\n");
    }
    if (asked.length > 1) {
      die("conductor: --done and --wont-do are mutually exclusive — a story either shipped or it did not\n");
    }
    storyMutation = asked[0];
    // The reason is validated BEFORE the range check reads state, so a valueless `--wont-do`
    // (which parseFlags yields as boolean `true`) is refused by its own rule and never falls
    // through str() into an exit-0-write-nothing.
    if (storyMutation === "wont-do") {
      const err = storyDispositionError({ state: "wont-do", reason: typeof wontDo === "string" ? wontDo : "" });
      if (err) { die(`conductor: ${err}\n`); }
    }
    const n = Number(f.story);
    const stories = Array.isArray(epic.stories) ? epic.stories : [];
    if (!Number.isInteger(n) || n < 1 || n > stories.length) {
      die(`conductor: --story ${escapeControls(f.story)} is out of range — '${escapeControls(id)}' has ${stories.length} stor${stories.length === 1 ? "y" : "ies"} (1-indexed)\n`);
    }
    storyIndex = n - 1;
    // The REPLACEMENT RULE, one level down from archiveGate()'s refusal to overwrite an
    // agent-recorded epic disposition, and for the same reason: a recorded terminal judgment is
    // somebody's decision and this verb does not silently destroy it. Correcting a mistaken
    // story disposition is deliberately not something this command does.
    const target = stories[storyIndex];
    // Echoed on success so an off-by-one is visible the moment it happens (gh#176).
    storyNote = ` — story ${n} (1-indexed): "${escapeControls(target.title)}"`;
    if (storyCorrection !== undefined) {
      if (!target.done && !isStoryDisposed(target)) {
        die(`conductor: story ${n} of '${escapeControls(id)}' (${escapeControls(target.title)}) records neither done nor a disposition — there is nothing to correct. Nothing was written.\n`);
      }
    } else if (isStoryDisposed(target)) {
      die(
        `conductor: story ${n} of '${escapeControls(id)}' already carries a recorded disposition ` +
        `('${escapeControls(target.disposition.state)}': ${escapeControls(target.disposition.reason)}). Replacing it would ` +
        "destroy a judgment somebody made. If it was recorded against the wrong story, " +
        `--story ${n} --correct-disposition "<why it was wrong>" reopens it and keeps the original beside the correction.\n`);
    }
    if (storyCorrection === undefined && storyMutation === "wont-do" && target.done) {
      die(`conductor: story ${n} of '${escapeControls(id)}' is already done — work that shipped cannot be dropped\n`);
    }
  } else if (f.done === true) {
    die("conductor: --done requires --story <n>\n");
  } else if (wontDo !== undefined) {
    die("conductor: --wont-do requires --story <n>\n");
  }

  // --attribute-commit <sha>: resolved before loadState() above, and appended here in the order
  // given as the full object names they resolved to.

  // The archive transition's conditions live in archive-gate.mjs, which every path that can
  // leave an epic at `archived` imports. They were inline here, which is precisely how they
  // came to bind this one path and none of the other four. The gate returns a refusal; this
  // command owns the exit code and the stderr, as it does for every other validation above.
  //
  // This command therefore holds NO lane test of its own. The one it used to hold compared
  // `epic.lane === "openspec"` strictly, so a lane-less epic — openspec-lane on every rendered
  // surface since resolveEpics() started normalizing it — slipped the gate entirely. The gate
  // now decides membership through constants.mjs's isOpenspecLane, the single predicate every
  // such site goes through.
  // The deferral assertion is BUILT here and validated by the gate: three flags, one record.
  // `--no-deferrals` makes "there are none" sayable, which is the whole point — an absence is
  // otherwise indistinguishable from never having looked.
  // FIRST-COLON, and it is correct for `--deferral` for one reason: its left half is an EPIC ID,
  // which cannot contain a colon. So `--deferral "t2:design.md § Deferred: the tricky part"`
  // splits where it must and the section keeps its colons. Verified before this was written.
  //
  // `::` IS ACCEPTED TOO (gh#179), and takes precedence where both appear. Deferral is ONE
  // concept spelled three ways across two verbs, and the two inline forms differed by a colon
  // with nothing at the call site to say why — so a caller arriving from `--declined-deferral`
  // guessed wrong and paid a full round trip, because the failure surfaces as a parse error and
  // not as a hint. Accepting the STRICTER separator everywhere is always safe: it can only make
  // an explicit split explicit, never move one. The reverse — teaching `--declined-deferral` to
  // accept a single colon between two free-text halves — is NOT safe and is not done; that is
  // the truncation its ambiguity refusal exists to prevent.
  const pairs = (raw, a, b) => [].concat(raw === undefined ? [] : raw)
    .filter(v => typeof v === "string")
    .map(v => {
      const explicit = v.indexOf("::");
      if (explicit !== -1) return { [a]: v.slice(0, explicit).trim(), [b]: v.slice(explicit + 2).trim() };
      const i = v.indexOf(":");
      return i === -1
        ? { [a]: v.trim(), [b]: "" } : { [a]: v.slice(0, i).trim(), [b]: v.slice(i + 1).trim() };
    });

  // `--declined-deferral "<what>:<why not>"` is the OTHER shape and cannot use the same rule:
  // BOTH halves are free text. First-colon truncates a <what> that carries one — measured in the
  // wild, "Set alwaysLoad:false to reclaim RAM:declined because X" recorded what="Set alwaysLoad",
  // which reads as an instruction to DO the thing being declined and rendered that way in
  // PROJECT.md. Last-colon is no better and is arguably worse: a reason is a sentence, so it
  // carries a colon more often than a short label does.
  //
  // There is no correct guess between two free-text halves, so this stops guessing. `::` is the
  // explicit separator; a single colon keeps working exactly as before; and a value that is
  // AMBIGUOUS — two or more colons with no `::` — is REFUSED. A refusal costs one re-run; the
  // silent truncation it replaces corrupted the record that dispositions exist to preserve, and
  // stayed live in a repo because its author correctly would not hand-edit state.json to fix it.
  const declinedPairs = (raw) => [].concat(raw === undefined ? [] : raw)
    .filter(v => typeof v === "string")
    .map(v => {
      const explicit = v.indexOf("::");
      if (explicit !== -1) {
        // FIRST `::`, so a reason may itself contain one.
        return { what: v.slice(0, explicit).trim(), reason: v.slice(explicit + 2).trim() };
      }
      const colons = (v.match(/:/g) || []).length;
      if (colons === 0) {
        die(
          `conductor: --declined-deferral ${escapeControls(JSON.stringify(v))} has no separator — it must read ` +
          `"<what>:<why not>", or "<what>::<why not>" where <what> itself contains a colon. ` +
          `The reason is what distinguishes a deliberate decline from work nobody considered, ` +
          `so it is not optional.\n`);
      }
      if (colons > 1) {
        die(
          `conductor: --declined-deferral ${escapeControls(JSON.stringify(v))} is ambiguous — it carries ${colons} colons, so ` +
          `where <what> ends cannot be inferred. Separate the halves explicitly with "::":\n` +
          `  --declined-deferral "<what>::<why not>"\n` +
          `Splitting on the first colon here would silently truncate <what> and dump the rest ` +
          `into the reason, which is the corruption this refusal replaces.\n`);
      }
      const i = v.indexOf(":");
      return { what: v.slice(0, i).trim(), reason: v.slice(i + 1).trim() };
    })
    // BOTH HALVES MUST BE NON-EMPTY. Gate 2: `":"` recorded {what:"", reason:""} and SATISFIED the
    // archive gate — a deferral assertion asserting literally nothing, which is the exact silence
    // archive-gate.mjs:208 exists to make impossible. `"x:"` and `"x::"` recorded a decline with no
    // reason, while the zero-colon refusal two lines up says the reason "is not optional". The
    // code disagreed with its own message.
    .map(pair => {
      if (!pair.what || !pair.reason) {
        die(
          `conductor: --declined-deferral needs BOTH halves non-empty — got ` +
          `what=${escapeControls(JSON.stringify(pair.what))}, reason=${escapeControls(JSON.stringify(pair.reason))}. What was declined, and why not: a blank ` +
          `half records a decline nobody can read, which is the silence this assertion removes.\n`);
      }
      return pair;
    });
  // A deferral assertion is written ONLY inside the `status === "archived"` branch below, so
  // supplying these flags on any other invocation computed the assertion, dropped it, and printed
  // "updated" — reporting a write that did not happen, in the project's own record. Refuse
  // instead, and NAME the correction path, because it exists and was merely undiscoverable:
  // re-archiving with --correct-disposition does overwrite the assertion cleanly (verified before
  // this guard was written, which is why this is a refusal rather than a new mechanism).
  //
  // The DISPOSITION flags share the rule (every-verb-refuses-what-it-does-not-read D7): `--outcome`,
  // `--reason` and `--carried-to` are recorded only inside that same branch, and supplied without
  // `--status archived` they were dropped while the command said every supplied value was already
  // held — false. The guard bound the deferral half of the set and not the half beside it.
  // `--correct-disposition` keeps its own refusal and is not moved here.
  const supplied = ["outcome", "reason", "carried-to", "deferral", "declined-deferral", "no-deferrals"]
    .filter(k => f[k] !== undefined);
  if (supplied.length && str(f.status) !== "archived") {
    die(
      `conductor: ${supplied.map(k => `--${k}`).join(", ")} ` +
      `${supplied.length === 1 ? "is" : "are"} recorded only when an epic is ARCHIVED, and this ` +
      `invocation does not archive '${escapeControls(id)}' — nothing would have been written.\n` +
      `  To record one: add --status archived --outcome <outcome> --reason "<why>".\n` +
      `  To CORRECT one already recorded: re-run the archive with ` +
      `--correct-disposition "<why the recorded one was wrong>" alongside the corrected flags.\n`);
  }

  // CONTRADICTORY ASSERTIONS (gh#233). `--no-deferrals` is the explicit claim that this change deferred
  // NOTHING; `--deferral` and `--declined-deferral` each name something it deferred or declined. Given
  // together, deferralAssertion() built one record holding both, and `deferrals: [...]` beside a
  // "there are none" claim is a record that contradicts itself — recoverable only with
  // `--correct-disposition`. Refused by name, before any write. Both siblings, not just the one the issue
  // named: a declined deferral is still a deferral. `--deferral`'s section half is NOT validated beyond
  // what it already is (gh#233's "section 'none'" aside is declined: the section is free text by design).
  if (f["no-deferrals"] === true && (f.deferral !== undefined || f["declined-deferral"] !== undefined)) {
    die(
      `conductor: --no-deferrals claims this change deferred nothing, and ` +
      `${escapeControls([f.deferral !== undefined && "--deferral", f["declined-deferral"] !== undefined && "--declined-deferral"]
        .filter(Boolean).join(" and "))} names something it did — two contradictory assertions. ` +
      "Pass --no-deferrals OR the deferral flag(s). Nothing was written.\n");
  }

  const asserted = f.deferral !== undefined || f["declined-deferral"] !== undefined || f["no-deferrals"] === true
    ? deferralAssertion({
        deferrals: pairs(f.deferral, "epic", "section"),
        declined: declinedPairs(f["declined-deferral"]),
      })
    : undefined;

  // `--correct-disposition "<why the recorded one was wrong>"`: the ONE way past the refusal
  // that protects an agent-recorded disposition (#130). Two refusals before any write, both
  // #79's shape:
  //   1. VALUELESS — parseFlags yields boolean `true`, str() drops it, and the correction would
  //      be silently downgraded to an ordinary (refused) archive with a confusing message.
  //   2. UNREACHABLE — the whole disposition block below sits inside `status === "archived"`,
  //      so `--correct-disposition` alone parses, writes nothing, exits 0 and prints "updated".
  //      Diagnosed by name rather than dropped.
  const correction = f.story === undefined ? str(f["correct-disposition"]) : undefined;
  if (f["correct-disposition"] !== undefined && f.story === undefined) {
    if (correction === undefined) {
      die(
        "conductor: --correct-disposition requires a reason saying why the recorded disposition " +
        "was wrong — it is kept on the record beside the one it supersedes\n");
    }
    if (status !== "archived") {
      die(
        "conductor: --correct-disposition corrects a recorded disposition, which only happens " +
        "at the archive transition — pass --status archived together with the --outcome (and " +
        "--reason) you meant to record. Nothing was written.\n");
    }
  }

  // ANNOUNCEMENTS OF A WRITE are buffered, never printed where the write happens. The archive
  // gate runs AFTER every field write below (it must decide on the record this call leaves), so
  // a line printed at the write would announce a cleared rank, parent or tombstone on a call the
  // gate then refuses — a report of a change that did not happen. Flushed only once every
  // refusal has had its turn, immediately before saveState().
  const announcements = [];

  // #166 — withdraw an attribution. Runs BEFORE the field writes below so a refusal leaves the
  // epic untouched, the same ordering every other guard in this file uses.
  const withdrawnEntries = [];
  if (f["withdraw-commit"] !== undefined) {
    const shas = withdrawTyped;
    // ITS OWN reason flag. `--reason` serves the DISPOSITION, and Gate 2 confirmed that borrowing
    // it made a withdrawal's reason become the reason the epic was delivered.
    const why = str(f["withdrawal-reason"]);
    if (!why) {
      die(
        `conductor: --withdraw-commit requires --withdrawal-reason "<why>" — a withdrawal is a ` +
        `correction, and a correction without its reason is indistinguishable from a deletion. ` +
        `(--reason is the DISPOSITION's, and is not reused here.)\n`);
    }
    // CONTRADICTORY IN ONE INVOCATION. Attribution appends further down, so attributing and
    // withdrawing the same sha in one call left it in BOTH arrays and reported success. Compared by
    // COMMIT IDENTITY where both sides resolve — `<C short>` and `<C full>` are the same commit —
    // and by spelling otherwise. Every attributed value resolved above, or the call was refused.
    const alsoAttributed = attributedTyped.filter((v, i) => shas.some(w =>
      withdrawResolved.has(w) ? withdrawResolved.get(w) === attributed[i] : w === v));
    if (alsoAttributed.length) {
      die(
        `conductor: cannot attribute and withdraw ${escapeControls(alsoAttributed.join(", "))} in one ` +
        `invocation — the two record contradictory things about the same commit.\n`);
    }
    const { remaining, removed, missing } = planWithdrawal(epic.attributedCommits, shas, withdrawResolved);
    if (missing.length) {
      die(
        `conductor: '${escapeControls(id)}' never attributed ${escapeControls(missing.join(", "))} — nothing to withdraw. ` +
        `It currently attributes: ${epic.attributedCommits && epic.attributedCommits.length ? escapeControls(epic.attributedCommits.join(", ")) : "(none)"}.\n`);
    }
    const withdrawnAt = new Date().toISOString();
    Object.assign(epic, withdrawnRecord(epic, { remaining, removed }, why, withdrawnAt));
    withdrawnEntries.push(...removed.map(sha => ({ sha, withdrawnAt })));
  }

  // gate-verdict-withdrawal — withdraw a recorded gate verdict. A FIELD WRITE like every other
  // one above the archive gate, so the gate below decides on the record this leaves. The WHOLE
  // entry moves — `superseded` included, because promoting it would resurrect a verdict nobody
  // re-asserted — into the append-only sibling `withdrawnGateReviews[]`, recorded rather than
  // erased. An emptied `gateReview` stays `{}`: every reader tests the gates, not the object.
  // Repeatable: distinct gates are withdrawn together under the one reason, in the order given.
  const gateWithdrawals = [];
  if (withdrawnGates.length) {
    const gates = epic.gateReview && typeof epic.gateReview === "object" ? epic.gateReview : {};
    const withdrawnAt = new Date().toISOString();
    for (const gate of withdrawnGates) {
      const key = `gate${gate}`;
      const withdrawal = { gate: Number(gate), entry: gates[key], reason: str(f["withdrawal-reason"]), withdrawnAt };
      delete gates[key];
      epic.withdrawnGateReviews = (Array.isArray(epic.withdrawnGateReviews) ? epic.withdrawnGateReviews : [])
        .concat([withdrawal]);
      gateWithdrawals.push(withdrawal);
    }
    epic.gateReview = gates;
  }

  if (str(f.title) !== undefined) epic.title = str(f.title);
  if (str(f["external-id"]) !== undefined) epic.externalId = str(f["external-id"]);
  if (setUrl !== undefined) epic.externalUrl = setUrl;
  if (str(f["external-updated-at"]) !== undefined) epic.externalUpdatedAt = str(f["external-updated-at"]);
  if (parent !== undefined) epic.parent = parent;
  const statusBefore = epic.status;
  if (status !== undefined) epic.status = status;
  // In-place field writes: the epic keeps its position in `state.epics[]`, its startedAt, its
  // gate verdicts, its links and its stories. Re-routing an epic must cost none of those — that
  // it used to is the whole reason remove-and-re-register was the only correction available.
  if (lane !== undefined) epic.lane = lane;
  if (planPath !== undefined) epic.planPath = planPath;
  if (specPath !== undefined) epic.specPath = specPath;
  // The ONE claim site outside pushEpic(): every other way an epic comes to hold a source
  // artifact is a creation, and creation routes through that sink. Attaching an artifact says
  // it is real work, so any sync-ignore tombstone saying it is not must go — the record must
  // not hold two opposite claims about one file, and this is the un-ignore path (derived from
  // an action the operator already takes, rather than a new verb nobody would find).
  for (const p of claimArtifacts(state, epic)) {
    announcements.push(`conductor: cleared the sync-ignore tombstone on '${escapeControls(p)}' — \`${escapeControls(epic.id)}\` now claims it\n`);
  }
  // A manual `rank` is a placement among ONE band's peers, so it does not survive a move to
  // another band — it would collide with that band's own 1..N numbering, and the number would
  // claim a position nobody chose in a set nobody compared. Cleared on a REAL band change only:
  // re-stating the priority an epic already has changes nothing and must not silently discard a
  // deliberate order. Announced on stderr rather than done silently — this is the one place
  // anything but `reorder` touches the field, and an unannounced clear is indistinguishable
  // from the rank never having been set. See lib/rank.mjs for the invariant.
  const newPriority = str(f.priority);
  if (newPriority !== undefined) {
    if (newPriority !== epic.priority && epic.rank !== undefined) {
      announcements.push(`conductor: cleared \`${escapeControls(epic.id)}\`'s rank (${escapeControls(epic.rank)}) — it was a ` +
        `placement among ${escapeControls(epic.priority)} epics, and this moves it to ${escapeControls(newPriority)}. ` +
        `Re-run \`reorder\` on the ${escapeControls(newPriority)} band to place it.\n`);
      delete epic.rank;
    }
    epic.priority = newPriority;
  }
  // CLEAR then SUPPLY, in that order and in ONE write — which is what makes `--clear-links
  // --link a --link b` the atomic replace the repair needs. Supplying alone appends; clearing
  // alone empties; together they replace.
  if (clearedLinks) epic.links = [];
  // IDENTITY IS type + target, and the rule lives in mergeLinks() (links.mjs) rather than here:
  // it binds every write surface, and implemented at this one it reached neither `add-epic` nor
  // `add-many`.
  if (suppliedLinks !== undefined) epic.links = mergeLinks(epic.links, suppliedLinks);
  if (reviewMode !== undefined) epic.reviewMode = reviewMode;
  if (verbosity !== undefined) epic.verbosity = verbosity;
  if (modelPairs !== undefined || clearModelRoles.length) applyEpicModel(epic, modelPairs, clearModelRoles);
  if (attributed.length) {
    if (!Array.isArray(epic.attributedCommits)) epic.attributedCommits = [];
    // gh#237 — A COMMIT IS RECORDED ONCE. A verbatim duplicate carries no information and only inflates
    // the counts Gate 2 reachability and integrity reason over; an agent retrying after a hook failure
    // hits it routinely. So it is a NO-OP, not a refusal: exit 0, said on stderr, nothing written for it.
    // Judged against the array AS THIS CALL LEAVES IT (a `--withdraw-commit X --attribute-commit X` pair
    // is refused above; a sha withdrawn by an EARLIER call is absent from the array and so re-attributes
    // normally), and within the call itself (`HEAD` and its full sha resolve to one name).
    const held = new Set(epic.attributedCommits);
    const skipped = [];
    for (const sha of attributed) {
      if (held.has(sha)) { if (!skipped.includes(sha)) skipped.push(sha); continue; }
      held.add(sha);
      attributedWritten.push(sha);
    }
    for (const sha of skipped) {
      announcements.push(
        `conductor: ${escapeControls(sha)} is already attributed to '${escapeControls(id)}' — recorded once, ` +
        "nothing written for it.\n");
    }
    const gate2 = epic.gateReview && epic.gateReview.gate2;
    const attributedBefore = epic.attributedCommits.slice();
    epic.attributedCommits.push(...attributedWritten);
    // gh#205 — attributing a commit AFTER a recorded Gate 2 can turn that verdict stale, and that is
    // sometimes right (it changed the implementation) and sometimes the rule's own exclusion (lifecycle
    // bookkeeping: the lessons task item 7 routes, the task-list tick, the archive move). The engine
    // classifies no commit, so it says what happened and names both ways out instead of staling in silence.
    // Fresh before, OR no coverage before (none-attributed / attribution-withdrawn): the first attribution
    // after a passing Gate 2 can stale it just the same.
    if (attributedWritten.length && gate2 && gate2.verdict === "pass" &&
        ["fresh", "none-attributed", "attribution-withdrawn"].includes(
          gateStaleness({ ...epic, attributedCommits: attributedBefore }, gate2).state)) {
      const after = gateStaleness(epic, gate2);
      if (after.state === "stale") {
        announcements.push(
          `conductor: attributing ${escapeControls(attributedWritten.join(", "))} moved '${escapeControls(id)}'s passing Gate 2 ` +
          `(reviewed up to ${escapeControls(String(gate2.headSha))}) to STALE — it does not reach the ` +
          `${after.uncovered.length ? after.uncovered.map(escapeControls).join(", ") : "attributed"} commit(s).\n` +
          "  If the commit changes the implementation, re-record Gate 2 over the new range. If it only records " +
          "lifecycle bookkeeping (lessons or feedback routed after the gate, a task-list tick, the archive move) it " +
          "is NOT attributed: undo this with " +
          `${asCode(orNoRemedy(() => `update-epic ${printedId(id)} --withdraw-commit ${escapeControls(attributedWritten[0])} --withdrawal-reason "<why>"`))}.\n`);
      }
    }
  }
  // `--description` REPLACES (durable rationale, one value); `--notes` APPENDS (an activity
  // trail). Writing either never touches the other, and an earlier note is never rewritten or
  // dropped — the two readings are both wanted, so neither may be collapsed into the other.
  if (description !== undefined) epic.description = description;
  for (const [key, v] of Object.entries(lineFields)) epic[key] = v;
  applyPlanning(epic, planning, new Date().toISOString());
  if (addedNonGoals.length) addNonGoals(epic, addedNonGoals, new Date().toISOString());
  if (nonGoalRemoval) removeNonGoal(epic, nonGoalRemoval.id, nonGoalRemoval.reason, new Date().toISOString());
  if (specDeltasWaived !== undefined) epic.specDeltasWaived = specDeltasWaived;
  if (gate1WaivedFlag !== undefined) epic.gate1Waived = gate1WaivedFlag;
  if (note !== undefined) {
    if (!Array.isArray(epic.notes)) epic.notes = [];
    epic.notes.push(noteEntry(note));
  }
  if (addedStories.length) {
    if (!Array.isArray(epic.stories)) epic.stories = [];
    epic.stories.push(...addedStories);
  }
  if (storyIndex !== undefined) {
    // The ROW SURVIVES in both branches. Deletion is never the answer to "this will not be
    // done": removing it destroys the record that the work was ever projected, which is exactly
    // the history an archived epic's reader needs.
    const row = epic.stories[storyIndex];
    if (storyCorrection !== undefined) {
      // The prior state moves, verbatim, under `corrections[]` (append-only: a second correction keeps the first).
      const prior = row.done ? { done: true } : { disposition: row.disposition };
      if (!Array.isArray(row.corrections)) row.corrections = [];
      row.corrections.push({ prior, reason: storyCorrection, correctedAt: new Date().toISOString() });
      row.done = false;
      delete row.disposition;
    }
    if (storyMutation === "done") row.done = true;
    else if (storyMutation === "wont-do") row.disposition =storyDisposition({ state: "wont-do", reason: wontDo });
  }

  // The unsets. AFTER every field write above, and it costs nothing that they cannot collide:
  // setting and clearing the same field in one invocation was refused before loadState().
  // `delete`, never `= undefined` — an undefined value is not an absent key, and absence is the
  // legal state the nullable declaration is about. It is also the exact shape the dangling-
  // reference sweep already uses for this field (`epicReferences()` in links.mjs drops a parent
  // with `delete e.parent`), so clearing does not invent a second removal.
  //
  // ANNOUNCED where the row says removal costs something beyond the field. Two of them hold or
  // key on ANOTHER RECORD — `parent` is an epic id, `externalUrl` is the sync procedure's dedup
  // key — and a cross-record pointer disappearing silently is the DATA half of the call-site
  // sweep. Same precedent as the rank clear and the archived-claim clear just below: the write
  // happens, and the consequence is said out loud rather than discovered later.
  for (const row of clearedRows) {
    const had = row.key in epic;
    delete epic[row.key];
    // release-planning-taxonomy: the join time belongs to the primary initiative and leaves with it.
    if (row.key === "initiative") delete epic.initiativeJoinedAt;
    if (had && row.clearNote) {
      announcements.push(`conductor: cleared \`${escapeControls(id)}\`'s ${row.flag} — ${row.clearNote}\n`);
    }
  }

  // THE ARCHIVE GATE RUNS HERE, after every field write and unset above, so it decides on the
  // record this invocation LEAVES. It used to run before them, and one call could therefore
  // archive a record the gate refuses (`--lane openspec --status archived` on a claude-code epic
  // with no Gate 2; an `--attribute-commit` the verdict does not cover; an `--add-story`; a
  // `--withdraw-commit`) and refuse one it accepts (`--story 1 --done --status archived` on the
  // last outstanding story). Nothing between here and saveState() reads what it decides on: the
  // completedAt stamp, the claim clear and the active-pointer sync all run after it. Every
  // refusal still exits before saveState(), so a refused call writes nothing.
  //
  // Note `status === "archived"`, not "the status CHANGED to archived": an epic already at
  // `archived` runs the full gate again on this invocation and records the disposition the
  // agent supplies. Re-archiving is an established shape here — `completedAt` below is already
  // guarded on `!epic.completedAt` precisely because this verb can be run twice — and it is
  // the only moment the documented `/opsx:archive` -> heal -> record flow can say `delivered`.
  // A REFERENCE THIS DISPOSITION STORES NAMES A REAL, OTHER EPIC — or nothing is written. Runs
  // BEFORE the gate decides, because a self-referential `--carried-to` SATISFIES the handoff
  // obligation: the gate that exists to stop a remainder vanishing reports success while recording
  // the work as owned by a record that has just ended.
  //
  // It binds wherever the reference is SUPPLIED, not only where it is demanded. The handoff demand
  // is `delivered`-only; a receiver named alongside a `killed` is still a claim about where work
  // went, and a false one is no less false for the company it keeps.
  //
  // `--carried-to ""` never arrives: requireFlagValues() already refuses a blank value-bearing flag
  // before loadState(), so the "empty" arm is unreachable from this flag — it is declared because
  // the SAME helper serves the deferral half, whose epic can be empty inside a non-blank value.
  if (status === "archived") {
    const REFERENCE_WHY = {
      empty: "the epic half is empty — an assertion that claims a reference and then declines to say what " +
        "it points at is not the sayable form of \"there are none\"",
      unknown: "no epic in this record carries that id — the work would be recorded as handed to nothing",
      self: "an epic cannot hand work to itself — that is the record that just ended, and it satisfies " +
        "the gate while conveying nothing",
    };
    const refuseReference = (flag, value, kind) => {
      die(
        `conductor: cannot archive '${escapeControls(id)}' — ${flag} ${escapeControls(JSON.stringify(value))}: ` +
        `${REFERENCE_WHY[kind]}. Nothing was written.\n`);
    };
    const carried = str(f["carried-to"]);
    if (carried !== undefined) {
      const bad = storedEpicIdError(carried, { self: id, state });
      if (bad) refuseReference("--carried-to", carried, bad);
    }
    // THE EPIC HALF of each asserted deferral, through the SAME helper — not a second copy of the
    // rule. The artifact-section half may be empty today and this change keeps it that way, so
    // `declinedPairs()`'s both-halves rule is NOT what is reused here. `--declined-deferral`'s own
    // `<what>` is free text and never an epic id, so none of this reaches it: a validation applied
    // to the wrong half would be this change's own defect class turned inward.
    for (const d of (asserted && Array.isArray(asserted.deferrals) ? asserted.deferrals : [])) {
      const bad = storedEpicIdError(d && d.epic, { self: id, state });
      if (bad) refuseReference("--deferral", (d && typeof d.epic === "string" ? d.epic : ""), bad);
    }
  }

  if (status === "archived") {
    const verdict = archiveGate(epic, {
      outcome: str(f.outcome), reason: str(f.reason),
      carriedTo: str(f["carried-to"]), deferralAssertion: asserted, correction,
      // The frame and the STORED status, so the gate can bind the TRANSITION into `archived` and
      // leave an invocation against an epic already there alone. `epic.status` is useless for that
      // here — the field writes above have already set it — which is why `snapshot` is read.
      frame: (state.detourStack || []).find(fr => fr && fr.pausedEpic === id),
      wasArchived: snapshot.status === "archived",
    });
    if (!verdict.ok) { die(`conductor: ${verdict.message}\n`); }
    // The gate BUILDS the record and this command writes it, so the disposition an epic ends
    // with is the one the gate validated — there is no second construction site to drift.
    if (verdict.disposition) epic.disposition = verdict.disposition;
    if (verdict.deferralAssertion) epic.deferralAssertion = verdict.deferralAssertion;
  }

  // AN UPDATE TO AN ARCHIVED `delivered` EPIC MAY NOT BREAK AN OBLIGATION ITS ARCHIVE MET. Such an
  // update never passes through `--status archived`, so the gate above never sees it: on 0.42.0
  // `--lane openspec` on an archived delivered claude-code epic left a delivered openspec-lane
  // record with no Gate 2, which integrity names nowhere.
  //
  // WHEN, every half read from `snapshot` (the stored record), never from `epic`:
  //   - the stored outcome is `delivered` — the only outcome that carries obligations;
  //   - the call does not archive (that case is the gate's, above);
  //   - the record will be archived when the call returns: EITHER the change directory is
  //     archived on disk — render()'s reconcileArchived() heal re-archives it whatever status
  //     this call writes, keeping the delivered disposition and running no gate, which is how
  //     `--status queued --attribute-commit <descendant>` slipped past two drafts — OR it is
  //     stored `archived` and the call carries no `--status` at all.
  // `str(f.status)` in the first half and raw `f.status === undefined` in the last are
  // deliberately different tests; do not fold them into one.
  //
  // PER OBLIGATION, and only a REGRESSION refuses: an obligation the record already failed is no
  // ground for refusal (a legacy record keeps its notes, links and priority editable), and an
  // already-failing handoff must not mask a Gate 2 this call breaks.
  {
    // ONE predicate, shared with the commit hook's amend handling (commit-nudge-reads-the-whole-move
    // Decision 7), so the hook can never print a withdrawal this refusal would refuse.
    const broken = deliveredRegression(id, snapshot, epic, { status: f.status });
    if (broken.length) {
      die(regressionRefusal({ id, snapshot, next: epic, broken, argv: argv.slice(1), status: str(f.status) }));
    }
  }

  // Every refusal has now had its turn: the write is going to happen, so say what it cleared.
  for (const line of announcements) errStream().write(line);

  // Stamp completedAt the moment an epic transitions TO archived (not merely re-saved
  // while already archived) — supports velocity tracking off startedAt/completedAt.
  if (status === "archived" && !epic.completedAt) epic.completedAt = new Date().toISOString();

  // #84 — an ARCHIVED epic cannot still be OWNED. The claim is an advisory "I am working on
  // this"; the work has ended, so leaving it behind is the dangling-reference shape the DATA
  // half of the call-site sweep names, and it would show in `owners` as live ownership of
  // finished work forever. CLEARED here rather than REFUSED: refusing to archive because a
  // marker was left set is pm refusing to work over an advisory signal, which is the one thing
  // #84 rules out. `claim` refuses at the other end — you cannot claim an archived epic — so the
  // two directions close the loop without either of them blocking real work.
  //
  // The sibling removal sites, enumerated mechanically (`rg -n '\.claim' scripts/lib/`): the
  // archive-drift heal (`reconcileArchived`, epic-progress.mjs), which archives through the SAME
  // helper — it once had no removal, and integrity blamed a hand-edit for the claim it left; the
  // holder's own `unclaim` (claims.mjs); and `remove-epic`, which needs no edit because the
  // claim is nested INSIDE the epic object and leaves with it. A detour PUSH/POP deliberately
  // does not clear it — parking an epic does not change who owns it, and the owner is exactly
  // who resumes it.
  if (status === "archived") {
    const released = releaseClaimOfEndedEpic(epic);
    if (released) errStream().write(released);
  }

  // Keep .active consistent with status — the two must never disagree.
  const previousActive = state.active;
  if (epic.status === "active") activate(state, id);
  else if (state.active === id) state.active = null;

  // The save's OWN answer to "did anything change", kept rather than discarded. saveState()
  // compares the whole body against disk and short-circuits a no-op; this command threw that
  // away and printed success unconditionally, which is why a same-valued --title, --status or
  // --priority ALREADY reported a write that did not happen. The rule binds the WRITE SURFACE
  // and not the two paths this change adds — a no-op link supply and a no-op clear are
  // INSTANCES of it, not its scope.
  const saved = saveState(state);
  owedReconcileNotice(state, previousActive);
  movedActiveNotice(state, previousActive);
  warnSummary(epic, statusBefore, state);
  render();

  // The success message is printed only after the record on disk is READ BACK and confirmed to
  // hold what this invocation claims to have written. Everything above verifies its own write;
  // this verifies the COMMAND, after render() has had its turn at the file too.
  if (attributedWritten.length) {
    // The RESOLVED names, which are what was written — comparing the typed strings would report a
    // short hash stored in full as "NOT in state.json" and exit 1 on a write that landed. Only the
    // ones THIS call appended: a duplicate was already there and nothing was written for it.
    const wrote = attributedWritten;
    const missing = missingAttributions(loadState(), id, wrote);
    if (missing.length) {
      die(
        `conductor: --attribute-commit wrote ${escapeControls(wrote.join(", "))} to '${escapeControls(id)}' and ` +
        `${escapeControls(missing.join(", "))} ${missing.length === 1 ? "is" : "are"} NOT in ${repoRel("state.json")} ` +
        "afterwards. NOTHING has been recorded for those commits — do not treat this epic's " +
        "attribution as current. Re-run the attribution, then verify with `git show` against the " +
        "COMMIT rather than against the working tree.\n");
    }
  }
  // I4 — the REMOVAL gets the same read-back the append has, and for the same reason: render()
  // writes the file again after saveState(), so a removal is exactly as vulnerable to being
  // silently undone as an append (#140's mechanism). Reporting a withdrawal that did not land
  // would be the false-write class this whole release is about, in the verb that fixes it.
  if (withdrawnEntries.length) {
    // The ENTRIES REMOVED are what was written, keyed by this invocation's timestamp so an earlier
    // withdrawal of the same entry cannot stand in for this one.
    const after = loadState().epics.find(e => e.id === id);
    const stillThere = withdrawnEntries.filter(({ sha, withdrawnAt }) =>
      (after && Array.isArray(after.withdrawnCommits) ? after.withdrawnCommits : [])
        .every(w => w.sha !== sha || w.withdrawnAt !== withdrawnAt)).map(w => w.sha);
    if (stillThere.length) {
      die(
        `conductor: --withdraw-commit did NOT land for ${stillThere.join(", ")} on '${escapeControls(id)}' — ` +
        repoRel("state.json") + " holds no withdrawal record for them afterwards. Do not treat " +
        "this epic's attribution as corrected; re-run the withdrawal.\n");
    }
  }
  // The gate withdrawal gets the same read-back, for the same #140 reason: render() writes the
  // file again after saveState(), so a removal can be silently undone after the save verified it.
  // The check is the pure missingGateWithdrawals() above, so the failure is testable without
  // forging a race.
  if (gateWithdrawals.length) {
    const notLanded = missingGateWithdrawals(loadState(), id, gateWithdrawals);
    if (notLanded.length) {
      die(
        `conductor: --withdraw-gate-review did NOT land for gate ${notLanded.join(", gate ")} on '${escapeControls(id)}' — ` +
        repoRel("state.json") + " still holds the verdict, or holds no withdrawal record for it, " +
        "afterwards. Do not treat this epic's gate record as corrected; re-run the withdrawal.\n");
    }
  }
  // NOT an error, and not a success line either. The record is correct and nothing failed —
  // refusing would be wrong — but "updated" tells a reader something happened when nothing did.
  // Routed through the SHARED reporter rather than kept as this verb's own if/else: the rule
  // binds the write surface, and a rule implemented once at the verb that introduced it is how
  // twenty siblings came to print success on a save that wrote nothing.
  // A `--status` the write did not keep. render() above runs the drift heal, which re-archives any epic whose
  // change directory is archived on disk — so `--status queued` on such an epic was written, then undone in the
  // same call, and "updated" claimed a status that is not there. Read back from the file, like every other claim
  // this command makes. The record is not wrong (the change IS archived), so this REPORTS rather than refuses: the
  // other fields the call supplied did land, and refusing would drop them.
  const statusUndone = status !== undefined && status !== "archived" && (() => {
    const after = loadState().epics.find(e => e.id === id);
    return !!after && after.status === "archived";
  })();
  const undoneNote = statusUndone
    ? ` — but --status ${escapeControls(status)} was NOT kept: its change directory is archived on disk, so the ` +
      "archive-drift heal restored `archived`. To reopen it, move the change back out of openspec/changes/archive/ " +
      "first (or leave it archived)."
    : "";
  reportSave(saved, {
    changed: `conductor: updated '${escapeControls(id)}'${storyNote}${undoneNote}`,
    unchanged: statusUndone
      ? `conductor: nothing changed on '${escapeControls(id)}'${undoneNote}`
      : `conductor: nothing changed on '${escapeControls(id)}' — every value this invocation supplied is ` +
        "already the value the record holds. Nothing was written.",
  });
}
