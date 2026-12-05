// scripts/lib/briefing.mjs
// Builds the SessionStart/PreCompact briefing text. Needs lib/active-pointer.mjs's
// staleMarker() (one-directional — active-pointer doesn't need anything back from here).

import { missionBriefLine } from "./mission-record.mjs";
import { boardsBriefLine } from "./boards-switch.mjs";
import { resolveEpics, missing, orderQueueWithDependencies, bar, CLAIMED_COMPLETION_NOTE } from "./epic-progress.mjs";
import { changelogAddedHeadlines, cmpVer, newestInstalledVersion, pluginVersion } from "./plugin-meta.mjs";
import { stampOfRecord } from "./state.mjs";
import { getAutonomy } from "./autonomy.mjs";
import { staleMarker } from "./active-pointer.mjs";
import { isRenderableLink, deferralHistory, deferralNote, daysSince } from "./links.mjs";
import { correctionMarking, correctionNote, outcomeOf, recordedDispositions } from "./disposition.mjs";
import { gateRemedy, gateTableRows } from "./archive-gate.mjs";
import { ungatedArchives, withdrawnArchiveNote } from "./integrity.mjs";
import { specSyncFindings, waivedSpecEpics } from "./spec-sync.mjs";
import { KNOWN_LANES, anyInwardProcedureEmittable, asCode, escapeControls, outwardApplies, printedId, releaseLine, releaseSummaries, orNoRemedy } from "./constants.mjs";
import { crossSpecLine } from "./cross-spec-review.mjs";
import { blockedWithoutDependsOnNote, dependencyNotes } from "./dependency-order.mjs";
import { conflictCount, conflictWarningLatched, consumeConflictWarning } from "./write-conflicts.mjs";
import { CONFLICT_WARN_THRESHOLD } from "./constants.mjs";
import { openspecCurrencyLines } from "./tool-currency.mjs";
import { openspecAddendaLines } from "./openspec-addenda.mjs";
import { resolvePlatform } from "./platform.mjs";
import { briefProfileLines, resolveProfile } from "./execution-profile.mjs";
import { briefGuardLines } from "./spend-guard.mjs";
import { spendEnabled } from "./spend-switch.mjs";
import { repoRel } from "./pm-paths.mjs";
import { OPENSPEC_OPS } from "./openspec-ops.mjs";

/** Every brief warning that prints an engine invocation, each `{id, render}` — THE registry
 *  buildBrief() renders them from, exported so the suite's Layer B builds a fixture for each entry
 *  and runs its remedy (emitted-commands-run-as-written): a warning added here without a fixture
 *  fails the suite. A brief line printing an engine verb that is NOT an entry here is a finding of
 *  the call-site sweep unless justified. */
export const BRIEF_REMEDIES = [
  {
    id: "tracker-refresh-owed",
    render: (active) => `  ⚠ TRACKER REFRESH OWED: re-read \`${active.externalUrl || active.externalId}\` ` +
      "(body, comments, labels, state) before drawing specs or a plan, then " +
      `${orNoRemedy(() => `\`record-tracker-refresh ${printedId(active.id)} --verdict unchanged|material-change --external-updated-at <iso>\``)}.`,
  },
  {
    id: "ungated-archive",
    render: (e) => `  ⚠ \`${e.id}\` — ${asCode(gateRemedy(e.id, 2))}`,
  },
  {
    id: "withdrawn-gate2-archive",
    render: (x) => `  ⚠ \`${x.epic.id}\` — ${withdrawnArchiveNote(x)} — ${asCode(gateRemedy(x.epic.id, 2))}`,
  },
  {
    id: "not-in-outward-tracker",
    render: (tracker, unmirrored) => `  ⚠ not yet in ${tracker.system} — create issues + record keys ` +
      // --external-updated-at, as the rules block's outward line (task 3.8): a key recorded without the
      // created issue's timestamp is counted never-re-read wherever an inward procedure reads it (E-I1).
      `(\`update-epic <id> --external-id <KEY> --external-url <url> --external-updated-at <iso>\`): ` +
      unmirrored.map(e => `\`${e.id}\``).join(", "),
  },
  {
    id: "blocked-without-depends-on",
    // Rendered by dependencyNotes() — the same function PROJECT.md's dependency warnings call — so the
    // brief's DEPENDENCY WARNINGS line and this entry cannot diverge (Gate 2 E-I3).
    render: blockedWithoutDependsOnNote,
  },
  {
    id: "never-re-read",
    // The remedy clears EVERY epic the line counts — including one linked through an outward-only
    // primary while a secondary makes the repo inward, whose link no inward procedure reads (repro.txt
    // §B8). `/pm:sync` alone never touches that epic, so it is named as the path for listed items only.
    render: (count) => `  ⚠ ${count} tracker-linked epic(s) never re-read since mirroring — re-read each and record it ` +
      "with `record-tracker-refresh <id> --verdict unchanged|material-change --external-updated-at <iso>` " +
      "(`/pm:sync` does this for the items it lists)",
  },
];
const briefRemedy = (id, ...args) => BRIEF_REMEDIES.find(r => r.id === id).render(...args);

/** The SPEC-SYNC block (handoff-demand-blind-spots D6): the `delivered-epic-spec-deltas-absent` set,
 *  computed by specSyncFindings() — the same function `integrity` reads, so the two surfaces cannot name
 *  different sets — under its own heading, capped, with an overflow line pointing at `integrity` (the
 *  remedy lives there), never at PROJECT.md. `[]` when nothing is reported. `opts.readIndex` is the
 *  injection point a test uses; the surfaces pass none. Lines only: every caller joins them through a
 *  line sink (buildBrief's L, the render verb's escapeControls). */
export function specSyncBlock(state, { readIndex } = {}) {
  // THE DEGRADE RULE (Gate 2 C1; gate-integrity): a check that CANNOT RUN — a failed index read, a
  // malformed `cat-file` answer — never takes the briefing or the render verb down with it. It
  // becomes ONE line naming the reason, and everything else is still emitted: the SessionStart
  // briefing is the one thing a session is guaranteed to see, and losing all of it to one check is
  // worse than any finding. `integrity` reports the same failure as the check being unavailable.
  let findings;
  try {
    findings = specSyncFindings((state && state.epics) || [], readIndex ? { readIndex } : {});
  } catch (e) {
    return [specSyncUnavailable(e), ""];
  }
  // A WAIVER is visible: a waived epic whose deltas really are missing reads the same as a clean one
  // unless something names it. One capped line, after any findings.
  const waived = waivedSpecEpics((state && state.epics) || []);
  const waivedLines = waived.length
    ? [`SPEC DELTAS WAIVED (${waived.length}): ${waived.slice(0, 5).map(id => `\`${id}\``).join(", ")}` +
       `${waived.length > 5 ? `, +${waived.length - 5} more` : ""} — deliberately not applied to the main specs, so no check reads ` +
       "them; clearing a waiver (see the update-epic command doc) puts an epic back under the check"]
    : [];
  if (!findings.length) return waivedLines.length ? [...waivedLines, ""] : [];
  const CAP = 5;
  const word = { absent: "absent", present: "still present", unpaired: "unpaired RENAMED line" };
  const L = ["SPEC DELTAS ABSENT FROM THE MAIN SPECS (a delivered change's archived spec deltas the main " +
    "specs in git's index do not hold — clears when the index holds them; run `integrity` for each remedy):"];
  // Destructured, so this emitter never spells the tracker-direction property scan's `.direction`
  // (conductor-14): a finding's `direction` says which way a header fails, nothing about a tracker.
  for (const { epic, dir, capability, direction: way, headers } of findings.slice(0, CAP)) {
    L.push(`  • \`${epic}\` — \`${dir}\` · \`${capability}\`: ${word[way]} ` +
      headers.map(h => JSON.stringify(h)).join(", "));
  }
  if (findings.length > CAP) L.push(`  (+${findings.length - CAP} more — see \`integrity\`)`);
  L.push(...waivedLines);
  L.push("");
  return L;
}

/** The one line a surface prints when the spec-sync check cannot run: the reason, escaped, first line
 *  only. Shared by the briefing, the render verb and `integrity`, so the three say it the same way. */
export function specSyncUnavailable(e) {
  const code = e && (e.code || (typeof e.status === "number" ? `exit ${e.status}` : null));
  const msg = String((e && e.message) || e || "unknown failure").split("\n")[0];
  return `spec-sync check unavailable: ${escapeControls(code ? `${code} — ${msg}` : msg)}`;
}

/** The PLAIN brief: every shortenable list in full (the NEXT_CAP ones at their historical cap), in the
 *  order PROJECT.md's "Briefing" section embeds it. The SessionStart hook uses buildBriefParts(). */
export function buildBrief(state, opts = {}) {
  return buildBriefParts(state, opts).plain;
}

const BOUNDED_RELEASES = 3;
const BOUNDED_LIST = 5;

/** `{plain, parts}`. `plain` is the text buildBrief() returns. `parts` is the same brief as the
 *  session-start fitter (session-cost.mjs fitBrief) consumes it: escaped strings in order with ONE
 *  `{lists}` slot where the shortenable lists go. In `plain` each list sits where it always did; in
 *  `parts` they are collected into the slot AFTER every obligation block, so shortening them can
 *  never reach a block that must be read whole. A list is `{heading, items, boundedCap, fromEnd, more}`:
 *  items are arrays of lines, `fromEnd` keeps the LAST n (releases: the most recent), and `more(n)` is
 *  the visible overflow line, which names where the rest really is. */
export function buildBriefParts(state, { consume = false, specSync = false, lessonRejects = null } = {}) {
  const epics = resolveEpics(state);
  const byId = Object.fromEntries(epics.map(e => [e.id, e]));
  const L = [];
  const boundedLists = [];
  const LISTS_SLOT = { slot: true };
  // A shortenable list. Expanded in place for `plain` (at `plainCap`, with `plainMore`'s overflow line if
  // any) and collected for the fitter. `boundedItems`, when given, replaces `items` in the fitter (a
  // compact form of the same rows). Nothing is emitted for an empty list.
  const emitList = ({ heading, items, boundedItems = items, plainCap = Infinity, plainMore = null, boundedCap, fromEnd = false, more }) => {
    if (!items.length) return;
    L.push({ list: true, heading, items, plainCap, plainMore });
    boundedLists.push({ heading, items: boundedItems, boundedCap, fromEnd, more });
  };

  const stamped = stampOfRecord(state, "0.0.0");
  const newest = newestInstalledVersion();
  if (newest !== null) {
    if (cmpVer(stamped, newest) < 0) {
      L.push(`⚠ pm ${stamped} → ${newest} available — run \`/reload-plugins\` (if you just updated the plugin), then \`/pm:upgrade\`.`);
      for (const h of changelogAddedHeadlines(stamped, newest)) L.push(`   - ${h}`);
      L.push("");
    }
  } else {
    const running = pluginVersion();
    if (running && cmpVer(stamped, running) < 0) {
      L.push(`⚠ pm ${stamped} → ${running} since this repo was set up — run \`/pm:upgrade\` (CLAUDE.md rules and epic schema may need refreshing).`);
      for (const h of changelogAddedHeadlines(stamped, running)) L.push(`   - ${h}`);
      L.push("");
    }
  }

  // gh#128 — the SAME question the block above asks, for a tool that cannot answer it itself.
  // pm is a plugin and auto-updates; OpenSpec is a CLI the user upgrades by hand, and
  // `openspec update` is a further manual per-project step nothing anywhere asks about. Sits
  // here, immediately after pm's own version nudge, because it is the same class of finding and
  // because a reader who scrolls past the top of a brief never sees a currency warning at all.
  // Emits nothing (and spawns nothing) unless this repo has an `openspec/` directory AND a
  // readable generated stamp — see tool-currency.mjs's guard-ordering note.
  // gh#262 — the same class of finding, same sink: pm text left inside a generated file, or no addenda section in the block.
  const openspecLines = [...openspecCurrencyLines(), ...openspecAddendaLines(resolvePlatform({}, state))];
  if (openspecLines.length) {
    for (const l of openspecLines) L.push(l);
    L.push("");
  }

  L.push("CONDUCTOR STATE — where we are and what's next");
  L.push(CLAIMED_COMPLETION_NOTE);
  L.push("");

  const activeEpic = state.active ? byId[state.active] : null;
  const active = activeEpic && activeEpic.status !== "archived" ? activeEpic : null;
  if (active) {
    const autonomous = getAutonomy(active).level === "autonomous" ? ", 🤖 autonomous" : "";
    L.push(`NOW: \`${active.id}\` (${active.lane}, ${active.role}, ${active.priority}${autonomous}) — ${bar(active.progress)}${staleMarker(active)}`);
    if (active.reconcileNeeded)
      L.push(`  ⚠ RECONCILE PENDING: re-validate this proposal before continuing (a detour touched shared code).`);
    // The refresh debt is re-taught every briefing rather than remembered by the session that
    // incurred it — a compaction is exactly when it would otherwise be lost, and it was incurred
    // at activation, which may have been many turns ago.
    if (active.trackerRefreshNeeded) L.push(briefRemedy("tracker-refresh-owed", active));
    // The active epic's EFFECTIVE execution profile (execution-profile-layered-settings D5): one line
    // per field with the layer it came from, plus a `model:` line only for a role that resolves to
    // something other than the default. Read from the raw state record, like the resolver expects.
    for (const l of briefProfileLines(resolveProfile(state, { epicId: active.id }))) L.push(`  ${l}`);
    // spend-budget-and-stuck-loop-guard: ONE `STOP: spend guard —` line for a stuck active epic. A plain
    // string among the obligations, so fitBrief() never shortens it. Computed from `state` alone — the
    // recorded verdicts and live overrides — and empty unless a limit is configured: the hook path reads
    // no ledger file and a repo with no limit gains no byte.
    for (const l of briefGuardLines(state, active.id)) L.push(l);
  } else if (activeEpic && activeEpic.status === "archived") {
    L.push(`NOW: (no active epic — \`${activeEpic.id}\` was archived; the active pointer clears on next /pm:sync or commit)`);
  } else {
    L.push("NOW: (no active epic set)");
  }
  // gh#249: with no active epic, every orchestrator token lands in `no-active-epic`. Said only while
  // spend tracking is on, so a repo that never opted in gains no byte.
  if (!active && spendEnabled(state)) {
    L.push("  ⚠ spend tracking is on and no epic is active — orchestrator tokens go unattributed; `set-active <id>`.");
  }
  L.push("");

  // At-or-above the threshold, and once per EPISODE of contention — not exactly-equal, and not
  // >= on its own. Exact equality shipped in 0.26.0 and was wrong for a reason it could not see:
  // conflictCount() is SAMPLED, not observed — it is only read when a briefing is composed — so
  // the warning required the count to be exactly 3 AT THAT MOMENT. A wedged writer or a hook
  // loop produces a BURST, so 3 skips warned and 7 did not: the warning was least likely to fire
  // in exactly the scenario it exists for, and its absence then read as evidence of health.
  // Bare >= is the other failure: it re-warns every briefing until a successful write, which is
  // the repeating-error storm that trains a reader to filter the message, at which point a real
  // signal has been made invisible. So: warn while unlatched, then latch (a marker file beside
  // the log — see write-conflicts.mjs), and let the next successful state write clear both.
  //
  // consume defaults to false because buildBrief() is ALSO called by render() to embed the
  // "Briefing" section into PROJECT.md — composing that document is not a session ever seeing
  // the warning. Consuming there meant the third skip's warning was rotated away by the very
  // render() call that produced it, so it landed once in a PROJECT.md the next render overwrites
  // and never reached a live SessionStart brief. Only brief()/snapshot() — the entry points that
  // actually deliver a briefing to a session — pass consume: true.
  const skipped = conflictCount();
  if (skipped >= CONFLICT_WARN_THRESHOLD && !conflictWarningLatched()) {
    // Name the count actually found, never the threshold: under >= they are the same number only
    // in the mildest case, and reporting "3" after a burst of 7 understates the very thing the
    // reader is being told to go look at.
    L.push(`⚠ ${skipped} state writes skipped on conflict — a writer may be wedged (${repoRel("write-conflicts.log")})`);
    if (consume) consumeConflictWarning();
  }

  if (state.detourStack.length) {
    L.push(`DETOUR STACK — ${state.detourStack.length} paused (LIFO, resume top first):`);
    for (let i = state.detourStack.length - 1; i >= 0; i--) {
      const f = state.detourStack[i];
      L.push(`  ⤷ paused \`${f.pausedEpic}\` — ${f.reason}`);
      // gh#94, the visibility half. Elapsed time and recurrence are stated as FACTS with no
      // marker and no imperative: a detour is the mechanism working, and nothing in this
      // repository's record supports a threshold (see deferralHistory() in links.mjs). It also
      // rides an existing CONDITIONAL block — a line that only appears when a stack exists is
      // not a line anybody learns to scroll past.
      const history = deferralHistory(state, f.pausedEpic);
      const days = daysSince(f.pausedAt);
      const note = deferralNote(history);
      if (days !== null || note) {
        L.push(`      ${[days === null ? null : `paused ${days}d`, note].filter(Boolean).join(" · ")}`);
      }
      if (f.spawnedDetour) L.push(`      detour in flight: \`${f.spawnedDetour}\``);
      if (f.reconcileOnResume)
        L.push(`      ⚠ ON RESUME: re-validate \`${f.pausedEpic}\` against \`${f.spawnedDetour}\`'s changes BEFORE coding.`);
    }
    L.push("");
  }

  const NEXT_CAP = 5;
  // gh#246: a queued openspec epic with no change on disk is still the work the user queued, often
  // the top priority. Dropping it made NEXT UP start at a lower-priority epic while PROJECT.md showed
  // the P1 with its warning, so the one view re-injected every session disagreed with the table. It is
  // listed with its state; the lanes rollup below still counts only epics whose change exists.
  const queuedByPriority = epics.filter(e => ["queued", "untriaged"].includes(e.status));
  const { ordered: queued, notes: starvationNotes } = orderQueueWithDependencies(queuedByPriority);
  if (queued.length) {
    L.push("NEXT UP (by priority, then lane):");
    for (const e of queued.slice(0, NEXT_CAP)) {
      const pa = e.parent ? `, parent: \`${e.parent}\`` : "";
      L.push(`  • \`${e.id}\` (${e.priority}, ${e.lane}, ${e.status}${pa}) — ${bar(e.progress)}${staleMarker(e)}${missing(e) ? ` ⚠ no change on disk — needs the \`${OPENSPEC_OPS.propose.skill}\` skill` : ""}`);
    }
    if (queued.length > NEXT_CAP) L.push(`  (+${queued.length - NEXT_CAP} more — see PROJECT.md)`);
    for (const note of starvationNotes) L.push(`  ⚠ ${note}`);
    const counts = {};
    for (const e of epics) if (!missing(e) && e.status !== "planned") counts[e.lane] = (counts[e.lane] || 0) + 1;
    const ordered = KNOWN_LANES.filter(l => counts[l]).map(l => `${l} ${counts[l]}`);
    const unknown = Object.keys(counts).filter(l => !KNOWN_LANES.includes(l)).sort().map(l => `${l} ${counts[l]}`);
    if (ordered.length || unknown.length) L.push(`  lanes: ${[...ordered, ...unknown].join(" · ")}`);
    L.push("");
  }

  // DEPENDENCY WARNINGS — deliberately OUTSIDE the `if (queued.length)` block above. The
  // inversion this reports is at its worst precisely when NEXT UP is empty or when neither
  // endpoint is in it: a P1 that cannot be started and a blocker nothing schedules. Nesting it
  // under the queue would hide it in exactly that case. Same lines PROJECT.md renders.
  const depNotes = dependencyNotes(epics);
  if (depNotes.length) {
    L.push("DEPENDENCY WARNINGS (an epic cannot be started until what it waits on moves):");
    for (const n of depNotes) L.push(`  ⚠ ${n}`);
    L.push("");
  }

  const plannedCount = epics.filter(e => e.status === "planned").length;
  if (plannedCount) {
    L.push(`planned: ${plannedCount} — see PROJECT.md`);
    L.push("");
  }

  // The mission (project-boards): ONE line, at most 200 bytes, a plain string among the obligations so fitBrief() never
  // shortens it. Absent with no current mission, so a repo that records none gains no byte.
  const missionLine = missionBriefLine(state);
  // The boards line (project-boards): default on, one line of at most 160 bytes, a plain string like the mission's, and absent while
  // `set-boards off` holds. It follows the mission line with no blank of its own, so its measured bytes are exactly the line and
  // its newline (overhead's `brief:boards`).
  const boardsLine = boardsBriefLine(state);
  if (missionLine) L.push(missionLine);
  if (boardsLine) L.push(boardsLine);
  if (missionLine || boardsLine) L.push("");

  // Releases — the same releaseSummaries() PROJECT.md renders, so a release cannot read as 12
  // epics on one surface and 11 on the other. One line each: the counts and what the release is
  // FOR. Each exclusion's reason is enumerated in PROJECT.md and readable in state.json; a brief
  // that recites every reason is a brief a reader learns to skip.
  const releases = releaseSummaries(state, epics);
  const releaseRow = (r, opts) =>
    [`  • ${releaseLine(r)}${crossSpecLine(state, epics, r.id, undefined, opts)}${r.intent ? ` — ${r.intent}` : ""}${r.target ? ` (target: ${r.target})` : ""}`];
  emitList({
    heading: "RELEASES:",
    items: releases.map(r => releaseRow(r, {})),
    // The SessionStart brief keeps each release's verdict and count but not the reviewer's free text
    // (crossSpecLine's `compact`), and only the most recent few; PROJECT.md "Releases" holds them all.
    boundedItems: releases.map(r => releaseRow(r, { compact: true })),
    boundedCap: BOUNDED_RELEASES, fromEnd: true,
    more: (n) => `  (+${n} older release${n === 1 ? "" : "s"} — see PROJECT.md "Releases")`,
  });

  // Same rule as PROJECT.md's Dispositions table: only records carrying a judgment, so the
  // migration's `unknown` stamps never crowd the brief. Capped like NEXT UP — the full list
  // is in PROJECT.md, which is the surface for enumeration.
  const dispositions = recordedDispositions(epics);
  emitList({
    heading: "DISPOSITIONS (recorded outcomes):",
    items: dispositions.map(({ epic, disposition: d }) => {
      const when = d.recordedAt ? ` (${d.recordedAt.slice(0, 10)})` : "";
      const why = d.reason ? ` — ${d.reason}` : "";
      const carried = d.carriedTo ? ` — carried to \`${d.carriedTo}\`` : "";
      return [`  • \`${epic.id}\` — ${outcomeOf(epic)}${correctionMarking(d)}${when}${why}${carried}${correctionNote(d)}`];
    }),
    plainCap: NEXT_CAP, plainMore: (n) => `  (+${n} more — see PROJECT.md)`,
    boundedCap: BOUNDED_LIST, more: (n) => `  (+${n} more — see PROJECT.md "Dispositions")`,
  });

  // Which epics, and each cell's text, from gateTableRows() — the one decision PROJECT.md renders too,
  // so a verdict cannot read as evidenced, or a gate as withdrawn, on one surface and not the other.
  const gated = gateTableRows(epics);
  emitList({
    heading: "GATE REVIEWS:",
    items: gated.map(row => [`  • \`${row.id}\` gate 1: ${row.gate1} · gate 2: ${row.gate2}`]),
    plainCap: NEXT_CAP, plainMore: (n) => `  (+${n} more — see PROJECT.md)`,
    boundedCap: BOUNDED_LIST, more: (n) => `  (+${n} more — see PROJECT.md "Gate reviews")`,
  });

  // The UNGATED-ARCHIVE notice — recomputed from state.json at every composition and NEVER
  // consumed on delivery. An `ungated` verdict is a standing record condition, not an episode:
  // it persists until a real Gate 2 supersedes it, so a notice that consumed would report it to
  // one session and hide it from every session after. That is the deliberate opposite of the
  // contention warning above, which describes a run of events that has already ended.
  //
  // No epic the archive backfill or the two creation paths register can ever appear here: they
  // are forbidden from writing a `gate2` entry at all, which is what keeps an unclearable
  // condition from being asserted en masse against changes archived before the conductor existed.
  const standing = ungatedArchives(epics);
  const ungated = standing.filter(x => x.kind === "ungated").map(x => x.epic);
  if (ungated.length) {
    L.push("UNGATED ARCHIVES (archived with no Gate 2 review — clears when a real verdict supersedes it):");
    for (const e of ungated.slice(0, NEXT_CAP)) {
      L.push(briefRemedy("ungated-archive", e));
    }
    if (ungated.length > NEXT_CAP) L.push(`  (+${ungated.length - NEXT_CAP} more — see PROJECT.md)`);
    L.push("");
  }
  // The WITHDRAWN kind, under its OWN heading and blank-delimited block, so the ungated heading
  // ("archived with no Gate 2 review") never encloses an epic whose review was recorded and then
  // taken back. Same recomputation, same never-consumed rule.
  const withdrawnArchives = standing.filter(x => x.kind === "withdrawn");
  if (withdrawnArchives.length) {
    L.push("WITHDRAWN GATE 2 ARCHIVES (archived with the Gate 2 verdict taken back — clears when a real verdict is recorded):");
    for (const x of withdrawnArchives.slice(0, NEXT_CAP)) {
      L.push(briefRemedy("withdrawn-gate2-archive", x));
    }
    if (withdrawnArchives.length > NEXT_CAP) L.push(`  (+${withdrawnArchives.length - NEXT_CAP} more — see \`integrity\`)`);
    L.push("");
  }

  // THE SPEC-SYNC BLOCK — only when the caller asks (brief() and snapshot() do). render()'s embedding
  // into PROJECT.md does NOT: the condition depends on git's INDEX, so a render between
  // `openspec archive` and `git add` would write a finding about a correct archive into a tracked
  // file that the closeout then commits, and PROJECT.md would change with staging state rather than
  // with the record (design D6). The `render` VERB prints it on stdout instead (render.mjs renderVerb).
  if (specSync) L.push(...specSyncBlock(state, specSync === true ? {} : specSync));

  // gh-228 — LESSON MATCHERS THE ENGINE REFUSED. A `detect:` that cannot work is rejected by
  // classifyLessons() with a named reason, the lesson-advice hook (which must stay silent) never fires
  // it, and until now nothing told the repo that owns it: only pm's own lessons-index test names a
  // reject. The caller passes classifyLessons().rejected and only the SessionStart briefing does, so
  // PROJECT.md and the PreCompact snapshot (both tracked or file-backed, and both built without it) do
  // not depend on the contents of docs/lessons/. Prints nothing when there is nothing to say. Each
  // reason carries text the lesson's author wrote, so it is escaped at THIS print site as well as by
  // the line sink.
  if (Array.isArray(lessonRejects) && lessonRejects.length) {
    L.push(`⚠ ${lessonRejects.length} lesson matcher${lessonRejects.length === 1 ? "" : "s"} rejected — the lesson-advice hook never fires ${lessonRejects.length === 1 ? "it" : "them"}; fix the \`detect:\` in docs/lessons/:`);
    for (const r of lessonRejects.slice(0, BOUNDED_LIST)) L.push(`  - ${escapeControls(r.file)}: ${escapeControls(r.reason)}`);
    if (lessonRejects.length > BOUNDED_LIST) L.push(`  (+${lessonRejects.length - BOUNDED_LIST} more in docs/lessons/)`);
    L.push("");
  }

  // Both ends of every handoff, so the epic that INHERITED work is as legible as the one that
  // carried it out — a relationship visible from one side only is how a remainder disappears.
  const handoffs = epics.filter(e => e.disposition && e.disposition.carriedTo);
  // The full HANDOFFS and EPIC LINKS lists live only in PROJECT.md's embedded "Briefing" section (the
  // plain text), which is what the bounded form's overflow line points at.
  emitList({
    heading: "HANDOFFS (work carried out of an archived epic):",
    items: handoffs.map(e => [
      `  • \`${e.id}\` carried work to \`${e.disposition.carriedTo}\`` +
        `${e.disposition.reason ? ` — ${e.disposition.reason}` : ""}`,
      `      \`${e.disposition.carriedTo}\` inherited it from \`${e.id}\``,
    ]),
    boundedCap: BOUNDED_LIST, more: (n) => `  (+${n} more — see PROJECT.md "Briefing")`,
  });

  const links = epics.flatMap(e => (e.links || []).filter(isRenderableLink).map(l => ({ from: e.id, ...l })));
  emitList({
    heading: "EPIC LINKS:",
    items: links.map(l => [`  • \`${l.from}\` ${l.type} \`${l.epic}\`${l.reason ? ` — ${l.reason}` : ""}`]),
    boundedCap: BOUNDED_LIST, more: (n) => `  (+${n} more — see PROJECT.md "Briefing")`,
  });

  // TRACKER SYNC — governed by DIRECTION, not by a tracker merely existing. Gating the drift
  // line on `state.tracker` alone is the half of #109 that lived here: a github-issues repo
  // whose rules block carries no outward instructions was told, every session, to create issues
  // for 29 epics. `outwardApplies` is the same resolved value rules.mjs reads, so the two
  // emitters cannot disagree again. Status-transition sync is still the agent's job (rules
  // block) and is NOT fabricated here.
  const tracker = state.tracker && state.tracker.system ? state.tracker : null;
  const secondaryTrackers = Array.isArray(state.secondaryTrackers) ? state.secondaryTrackers : [];
  const inwardHere = anyInwardProcedureEmittable(tracker, secondaryTrackers);
  const trackerLines = [];
  if (tracker && outwardApplies(tracker)) {
    const unmirrored = epics.filter(e =>
      ["queued", "active", "paused"].includes(e.status) && !missing(e) && !e.externalId);
    trackerLines.push(unmirrored.length
      ? briefRemedy("not-in-outward-tracker", tracker, unmirrored)
      // With a secondary configured, an external id no longer shows WHICH tracker holds the link (a
      // secondary-linked epic carries one too), so the line claims only what it checked. Attributing
      // by URL shape was rejected: only a github-issues URL is predictable, and a partial attribution
      // is a second rule to drift.
      : secondaryTrackers.length
        ? "  ✓ every active epic carries an external link (this record cannot tell which tracker holds it)"
        : `  ✓ all active epics are mirrored to ${tracker.system}`);
  }
  // Freshness — locally computable and nothing more. How many linked items have NEWER remote
  // activity is a network call the engine is forbidden to make, so the honest population is the
  // one whose content has never been read since it was mirrored.
  //
  // SCOPED AWAY FROM TERMINAL EPICS (gh-138), and the reading of "terminal" is `status ===
  // "archived"` — the same one 0.30.0's `superseded-epic-never-ended` and
  // `delivered-release-epic-left-open` use, because a user who learns the rule at one surface
  // must not be surprised at another. Measured when gh-138 was filed: of 59 counted here, 29
  // were archived or had an already-closed item, twenty of them epics 0.27.0 had DELIVERED. Half
  // the number was work that can never happen, and the remedy the line names provably could not
  // clear it — `/pm:sync` reads OPEN items, and an epic that ended has no open item to read. An
  // inflated count is how a true warning gets ignored, and an ignored warning enforces nothing.
  //
  // THE ARCHIVE DISPOSITION IS THE DISCHARGE — deliberately, rather than a terminal watermark.
  // The obligation is "re-read the linked item before the epic becomes the work"; an epic that
  // ended never becomes the work again, whatever its outcome. rules.mjs's `closedItemStep()`
  // already ships that semantics in the instruction half — "An epic that is already `archived`
  // owes nothing here — it ended, and a record that ended does not need a second ending" — so
  // counting those epics was the engine contradicting text it emits. A terminal watermark would
  // be a SECOND mechanism for what the disposition already accomplishes, with its own writer,
  // its own verb and its own staleness story.
  //
  // `inCompletionScope` is deliberately NOT applied, and for a DIFFERENT reason than the two
  // 0.30.0 checks give: those exempt epics whose ending is already explained, whereas here every
  // ending discharges regardless of outcome or provenance. Applying it would re-include exactly
  // the EXPLAINED_OUTCOMES and archive-backfilled epics — the inverse
  // of the fix. `later` and `planned` stay in scope: they can still become work.
  const neverReRead = epics.filter(e =>
    e.externalId && !e.externalUpdatedAt && !missing(e) && e.status !== "archived");
  if (inwardHere && neverReRead.length) {
    trackerLines.push(briefRemedy("never-re-read", neverReRead.length));
  }
  // The block renders whenever it HAS something to say, not only when a PRIMARY tracker exists.
  // Gating the whole block on `tracker` split two emitters that read the same predicate: the
  // sync nudge below fires for a secondary-only inward repo, while the freshness line above was
  // computed, pushed, and then silently dropped for exactly that repo. Same question, opposite
  // answers, at two emitters — #109's shape, at the sibling of the site #109 was found at.
  //
  // The primary-tracker heading is unchanged byte-for-byte; only the no-primary case is new.
  if (trackerLines.length) {
    const label = tracker
      ? `${tracker.system}${tracker.projectKey ? ` · ${tracker.projectKey}` : ""}`
      : secondaryTrackers.map(st => `${st.system}${st.repo || st.projectKey ? ` · ${st.repo || st.projectKey}` : ""}`).join(", ");
    L.push(`TRACKER SYNC (${label}):`);
    for (const line of trackerLines) L.push(line);
    L.push("");
  }

  // Non-blocking sync nudge — only where an inward procedure is actually emittable. An
  // outward-only tracker cannot produce new inward items, and a scope-less inward tracker names
  // nothing to list; in both cases the rules block gives no inward procedure to run, so the
  // nudge would instruct an action the repo has no instructions for. Deliberately no "time
  // since last sync": session restarts here are infrequent enough that a bare nudge is enough.
  const trackerCount = (tracker ? 1 : 0) + secondaryTrackers.length;
  if (inwardHere && trackerCount > 0) {
    const systems = [...(tracker ? [tracker.system] : []), ...secondaryTrackers.map(st => st.system)];
    const label = trackerCount === 1 ? "tracker" : "trackers";
    L.push(`💡 ${trackerCount} ${label} configured (${systems.join(", ")}) — consider \`/pm:sync\` this ` +
      "session to pull in any new issues.");
    L.push("");
  }

  // WHERE THE SHORTENABLE LISTS GO in the bounded form: after every obligation block above, before the
  // standing instructions below. `plain` ignores the slot (its lists were expanded in place).
  L.push(LISTS_SLOT);

  // The lifecycle-marker obligation — instruction, always, and deliberately in the BRIEF as well
  // as the rules block. The engine infers lifecycle exclusion from nothing: the marker is
  // agent-declared, so an agent who never reads it leaves every self-referential archive task
  // counting as outstanding work forever. Re-taught every briefing for the same reason the
  // refresh debt is: a compaction is exactly when an obligation learned once is lost.
  L.push("LIFECYCLE TASKS (pm): a task that is bookkeeping about the change's own lifecycle — above " +
    "all the one that archives the change itself, which always qualifies — carries the literal " +
    "`<!-- pm:lifecycle -->` on its task line. Mark it when the source is authored OR AMENDED; a " +
    "source predating this capability gets the marker the first time you touch it.");
  L.push("");

  // Re-injected RULES reminder — survives compaction because SessionStart re-fires (source=compact).
  L.push("RULES (pm): classify detours before fixing — minimal → fix+commit then `/pm:detour --minimal`; " +
    "substantial → `/pm:detour` (own proposal + PUSH). After any state change, `/pm:status`. " +
    "Resume via `/pm:resume` + reconcile gate. Mirror every PUSH/POP to a one-line Honcho memory.");
  L.push("");
  L.push("Manage with /pm:status · /pm:next · /pm:detour · /pm:resume, or the `conductor` skill.");
  // THE LINE SINK (user-text-never-forges-output): every entry of L is one line the engine composed,
  // and none legitimately holds a control character — so escaping each entry here, at the one join,
  // is what guarantees no stored value (a reason, a title, a release id, a tracker scope) can begin a
  // line of the brief, whichever interpolation carried it. escapeControls() is idempotent, so the
  // shared helpers that already escape (gateTableRows) are not double-escaped.
  const plain = [];
  const parts = [];
  for (const x of L) {
    if (typeof x === "string") { plain.push(escapeControls(x)); parts.push(escapeControls(x)); continue; }
    if (x === LISTS_SLOT) {
      parts.push({ lists: boundedLists.map(l => ({
        ...l, heading: escapeControls(l.heading),
        items: l.items.map(it => it.map(escapeControls)),
        more: (n) => escapeControls(l.more(n)),
      })) });
      continue;
    }
    plain.push(escapeControls(x.heading));
    for (const it of x.items.slice(0, x.plainCap)) for (const line of it) plain.push(escapeControls(line));
    if (x.plainMore && x.items.length > x.plainCap) plain.push(escapeControls(x.plainMore(x.items.length - x.plainCap)));
    plain.push("");
  }
  return { plain: plain.join("\n"), parts };
}
