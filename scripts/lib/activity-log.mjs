// scripts/lib/activity-log.mjs
// #111 — the optional activity log. OFF BY DEFAULT; on in the maintainer's repos.
//
// THE CONDITION THIS FEATURE HAD TO MEET, in the issue's own words: "If the reader is not in the
// same release, this feature should not ship." A log nothing reads is a data graveyard that
// costs write-path complexity, rotation, retention and a purge CLI, and returns nothing. So the
// reader (lib/activity-report.mjs, the `activity` verb) is not a follow-up — it ships here, and
// each thing this file records exists because a named question needs it. Nothing is recorded
// "in case it is useful later"; that phrase is the failure mode.
//
// ONE CHOKEPOINT, NOT AN INSTRUMENTATION SWEEP. Events are DERIVED by diffing state.json across
// one invocation, from conductor.mjs's dispatch — not emitted by hand from each of the ~25
// verbs that write state. That matters for a reason this repository has measured: a list of
// call sites typed from memory goes stale the moment a caller is added, and a verb added later
// that forgot to emit would be invisible in exactly the log built to find invisible things.
// The diff cannot forget.
//
// IT SURVIVES process.exit(). Verified mechanically before choosing this shape:
// `rg -n "process\.exit" scripts/lib/` finds one MUTATING verb that writes state and then exits
// non-zero (update-epic's post-write attribution read-back). process.exit() skips `finally`, so
// the handler is registered with process.on("exit") — which runs synchronously on that path too.
//
// IT NEVER BREAKS THE RUN IT OBSERVES. Same rule write-conflicts.mjs opens with, and for the
// same reason: every filesystem call here is inside a try/catch, mkdirSync included. A crash in
// the observer converts a working command into a visible failure, and it would fire precisely
// when the filesystem is already in trouble.

import fs from "node:fs";
import path from "node:path";
import {
  ACTIVITY_SEGMENT_MAX_BYTES, ACTIVITY_RETENTION_MAX_BYTES, escapeControls,
} from "./constants.mjs";
import { isInitialized, loadState, saveState } from "./state.mjs";
import { ARTIFACT, storeOps } from "./store.mjs";
import { isDetachedTree } from "./git.mjs";
import { reportSave, STATE_UNCHANGED } from "./save-report.mjs";
import { checkedPositionals } from "./argv-surface.mjs";
import { die } from "./command-exit.mjs";
import { currentCwd, currentEnv } from "./invocation.mjs";
import { profileDeltas } from "./execution-profile.mjs";
import { recordFile } from "./pm-paths.mjs";

/** Re-derived per call, like write-conflicts.mjs's: the tests cache-bust by moving
 *  CLAUDE_PROJECT_DIR, and a module-scope constant would freeze the first repo seen. */
export function activityRoot() {
  return currentEnv().CLAUDE_PROJECT_DIR || currentCwd();
}
export function activityDir() {
  return recordFile(activityRoot(), "activity");
}

/** Is the log on for this repo? Absent config means OFF — the issue's stated posture, and the
 *  only default under which a daily consumer inherits no cost at all. */
export function activityEnabled(state) {
  return !!(state && state.activityLog && state.activityLog.enabled === true);
}

/** `set-activity-log <on|off>` — the toggle. Off is the default and stays the default.
 *
 *  An ADDED OPTIONAL FIELD (`state.activityLog`), so there is deliberately NO `MIGRATIONS` entry:
 *  a state file written by the previous version loads unchanged and resolves to off, which is
 *  the same answer the field's absence already gives. A migration is for data that must be
 *  TRANSFORMED to stay valid, and nothing here is. */
export function setActivityLog() {
  if (!isInitialized()) {
    die("conductor: run /pm:init first\n");
  }
  // The check's classified positional, never `process.argv[3]`, which holds `--force` when the line
  // carries no positional (argv-surface.mjs checkedPositionals).
  const [arg] = checkedPositionals("set-activity-log");
  if (arg !== "on" && arg !== "off") {
    die("usage: conductor.mjs set-activity-log <on|off>\n");
  }
  const state = loadState();
  state.activityLog = { ...(state.activityLog || {}), enabled: arg === "on" };
  const saved = saveState(state);
  reportSave(saved, {
    changed: `conductor: activity log ${arg}${arg === "on"
      ? ` — writing to ${escapeControls(activityDir())} (git-ignored). Read it with \`activity\`.`
      : " — nothing further is recorded. What was already recorded is kept."}`,
    unchanged: `conductor: the activity log was already ${arg} — ${STATE_UNCHANGED}`,
  });
}

/** Segment file names, oldest first.
 *
 *  ISO-8601 segment starts sort lexicographically in chronological order, which is the whole
 *  argument for timestamped names over sequence numbers: retention (prune oldest) and scoping
 *  (read only the window in question) are answerable FROM THE FILENAME, without opening a file.
 *  A sequence number requires reading to learn what period it covers. */
export function segments(dir = activityDir()) {
  try {
    return fs.readdirSync(dir).filter(n => /^activity-.*\.log$/.test(n)).sort();
  } catch { return []; }
}

/** A filename-safe ISO timestamp. `:` is illegal on some filesystems and awkward on all of
 *  them; `.` would make the extension ambiguous. Both become `-`, which preserves the
 *  lexicographic-equals-chronological property the naming scheme rests on. */
export function segmentName(at = new Date()) {
  return `activity-${at.toISOString().replace(/[:.]/g, "-")}.log`;
}

/** Delete oldest segments until the directory total is under the cap.
 *
 *  Called ONLY at a rotation boundary, never on the write path. That is the maintainer's own
 *  resolution of the tension the issue names: age-based pruning requires READING the log, which
 *  the write-conflict log deliberately avoids, so the read happens once per segment rather than
 *  once per event. `statSync` is O(1) and `rmSync` is O(1) — the body is never parsed.
 *
 *  1 GB is a BACKSTOP AGAINST PATHOLOGY, not an operating point: at 191 bytes per event it is
 *  ~5.5 million events, which is centuries at pm's own measured rate. It is per PROJECT and this
 *  is intended to run in ~22 of them, so the stated worst case is 22 GB and the measured real
 *  case is a few megabytes total. */
export function pruneToCap(dir = activityDir(), cap = ACTIVITY_RETENTION_MAX_BYTES) {
  const removed = [];
  try {
    const names = segments(dir);
    const sized = names.map(n => {
      let size = 0;
      try { size = fs.statSync(path.join(dir, n)).size; } catch { /* vanished mid-walk */ }
      return { name: n, size };
    });
    let total = sized.reduce((a, s) => a + s.size, 0);
    // NEVER prunes the last remaining segment, whatever the cap. A cap smaller than one segment
    // would otherwise delete the file that is about to be written to, and the log would record
    // nothing while reporting that retention was working.
    for (const s of sized) {
      if (total <= cap || sized.length - removed.length <= 1) break;
      try { fs.rmSync(path.join(dir, s.name), { force: true }); removed.push(s.name); total -= s.size; }
      catch { /* best effort */ }
    }
  } catch { /* observability only */ }
  return removed;
}

/** The segment-name choice that used to live here — `currentSegment(dir)`, which returned a PATH —
 *  moved INTO appendEvents() in 0.48.0 (task 1.4) and became a choice between artifact NAMES there.
 *  It was not worth keeping as a function once its only caller stopped needing a path: a helper that
 *  builds a path is exactly what a store with no paths cannot use, and leaving it here would invite
 *  the next caller to reach the filesystem directly again.
 */

/** Append already-built event objects. One JSON object per line. */
export function appendEvents(events) {
  if (!events || !events.length) return;
  // gh#175: a per-session event trail, and a tree nobody is working in has no session to trail.
  // Found by the call-site sweep AFTER the four siblings were done — the exact absent-edit shape
  // the sweep is mandatory for, in the change that ships against it.
  //
  // ASKS ABOUT THE TREE IT IS ABOUT TO WRITE, not about the frozen ROOT. activityDir() re-derives
  // its root per call so tests can move CLAUDE_PROJECT_DIR; guarding ROOT instead would suppress a
  // write to a DIFFERENT tree than the one probed. Gate 2 caught it as a red CI run — every CI
  // checkout is detached, so a frozen-ROOT guard fired against temp-dir writes and the CLI could
  // never show it, because there one root is fixed at startup and the two can never diverge.
  if (isDetachedTree(activityRoot())) return;
  try {
    // THE APPEND IS THE STORE'S (0.48.0 task 1.4). Only the LAST step of this function was a raw
    // write: the segment CHOICE below is a decision (rotate when the newest one is full, prune when
    // rotating), and it is expressed in artifact names rather than paths so a memory store can hold
    // the same segments under the same keys.
    const store = storeOps();
    const newest = store.list(ARTIFACT.ACTIVITY_PREFIX).at(-1);
    const target = newest && store.size(`${ARTIFACT.ACTIVITY_PREFIX}${newest}`) < ACTIVITY_SEGMENT_MAX_BYTES
      ? newest
      : (pruneToCap(activityDir(), ACTIVITY_RETENTION_MAX_BYTES), segmentName());
    store.append(`${ARTIFACT.ACTIVITY_PREFIX}${target}`, events.map(e => JSON.stringify(e)).join("\n") + "\n");
  } catch { /* observability only — never fail the run being observed */ }
}

// ───────────────────────── the diff ─────────────────────────

const byId = (state) => new Map((state && state.epics ? state.epics : []).map(e => [e.id, e]));
const framesOf = (state) => (state && Array.isArray(state.detourStack) ? state.detourStack : []);
/** THE FIELDS push-detour WRITES — `{ pausedEpic, pausedAt, reason, spawnedDetour, reconcileOnResume }`,
 *  the only frame shape any verb or migration has ever produced (`git log -S pausedEpic` reaches the
 *  initial commit). This used to read `f.epic || f.epicId || f.id`, keys nothing writes, so every detour
 *  event carried `epic: null` and its unit test passed only against a hand-built `{ epic }` frame. A
 *  fallback to a key nobody writes is not tolerance; it is the defect. */
const frameField = (f, k) => (f && typeof f === "object" && typeof f[k] === "string" && f[k] ? f[k] : null);
/** A frame's IDENTITY across one invocation. push-detour refuses to pause an epic already on the stack,
 *  so `pausedEpic` is unique among live frames; `pausedAt` separates a pop and re-push of the same
 *  epic. Serialised with JSON.stringify so no separator character can collide. */
const frameKey = (f) => JSON.stringify([frameField(f, "pausedEpic"), frameField(f, "pausedAt")]);
/** The frames in `from` that `to` does not hold, as a MULTISET difference — two malformed frames share a
 *  key, and a set difference would report one of them. Order is `from`'s. */
function framesMissing(from, to) {
  const left = new Map();
  for (const f of framesOf(to)) left.set(frameKey(f), (left.get(frameKey(f)) || 0) + 1);
  const out = [];
  for (const f of framesOf(from)) {
    const k = frameKey(f);
    if (left.get(k)) left.set(k, left.get(k) - 1);
    else out.push(f);
  }
  return out;
}

/** What one invocation changed in an epic's `autonomy` block, or null when nothing did. The level
 *  (absent reads as `off`, set-autonomy's own default) and COUNTS of what moved — grants added, grants
 *  newly revoked, notifications added. Counts, not contents: the block itself is in state.json, and
 *  the question here is WHEN trust was granted or taken back and when a decision was made in the
 *  user's absence, not a second copy of what was decided. */
function autonomyDelta(prev, next) {
  if (JSON.stringify(prev || null) === JSON.stringify(next || null)) return null;
  const p = prev && typeof prev === "object" ? prev : {};
  const n = next && typeof next === "object" ? next : {};
  const arr = (v) => (Array.isArray(v) ? v : []);
  const revokedCount = (a) => arr(a.preAuthorized).filter(g => g && g.revoked).length;
  return {
    from: typeof p.level === "string" ? p.level : "off",
    to: typeof n.level === "string" ? n.level : "off",
    granted: Math.max(0, arr(n.preAuthorized).length - arr(p.preAuthorized).length),
    revoked: Math.max(0, revokedCount(n) - revokedCount(p)),
    notified: Math.max(0, arr(n.notifications).length - arr(p.notifications).length),
  };
}

/** WHICH KIND OF REMOVAL a frame's departure was — BY VERB, because the diff alone cannot tell.
 *  `set-active` accepts an epic that is on the stack, so after `set-active e1` on a paused e1, a
 *  `pop-detour e1` and a `drop-detour e1` (pushed --no-reconcile) make byte-identical changes to the
 *  stack, the pointer and the status. The pop RESUMES a pause and the drop ENDS one, and the reader
 *  must not count one as the other. A frame removed by any OTHER verb is still recorded — the diff
 *  cannot forget it — under `detour-removed`, which does not claim to know which of the two it was. */
function removedKind(verb) {
  if (verb === "pop-detour") return "detour-pop";
  if (verb === "drop-detour") return "detour-drop";
  return "detour-removed";
}

/** Every state transition this invocation caused, as event objects.
 *
 *  PURE — no clock, no filesystem, no argv. `meta` carries the invocation's identity so the
 *  whole thing is testable without a subprocess, and so the "what changed" logic and the "who
 *  did it" logic cannot drift into each other.
 *
 *  WHAT IS RECORDED, AND THE QUESTION EACH ONE ANSWERS. This list is the feature's contract with
 *  itself; a field with no question behind it is the graveyard starting:
 *    epic-created / epic-removed / epic-status  → how long did an epic sit `queued` before it
 *                                                 was picked up, and what is its lifecycle
 *    epic-lane                                  → which lane was chosen, and was it re-routed
 *                                                 later (i.e. did the work prove it wrong)
 *    detour-push / detour-pop / detour-drop     → how many detours interrupted an epic (pushes), and
 *                                                 whether each pause was resumed (pop) or ended (drop);
 *                                                 each names the paused `epic` and its `detour`.
 *                                                 `detour-removed`: a frame another verb removed
 *    gate-review                                → when a gate verdict was recorded, in sequence
 *    reconcile-recorded                         → when a reconcile verdict was recorded against which
 *                                                 detour, and whether it corrected an earlier one —
 *                                                 read in the same GATES sequence
 *    profile-setting                            → a profile field (verbosity, model per role, a lane's
 *                                                 review) changed at some layer: names the layer, the
 *                                                 field, and from/to
 *    epic-priority / epic-autonomy / review-mode → what was re-prioritised, what trust was granted or
 *                                                 revoked (and what was notified in the user's
 *                                                 absence), and when review intensity changed
 *    gate-withdrawn                             → when a recorded verdict was taken back, in the
 *                                                 same sequence (growth of withdrawnGateReviews)
 *    epic-claimed / epic-released               → which session did which work (#84's secondary
 *                                                 benefit, made queryable)
 *    state-write                                → the write happened and produced nothing above.
 *                                                 This is the load-bearing one: with a revision
 *                                                 on every line, a revision that state.json has
 *                                                 reached and the log never saw is a write the
 *                                                 ENGINE did not make — a hand-edit. That is
 *                                                 #110's "gate defeated silently", found by a
 *                                                 query instead of by `jq` across 15 repos. */
export function diffEvents(before, after, meta = {}) {
  const base = { at: meta.at || new Date().toISOString(), verb: meta.verb || "unknown" };
  if (meta.session) base.session = meta.session;
  // A REVISION RANGE, not a single number, and this is the detail that decides whether
  // out-of-band detection is a signal or noise. One invocation legitimately bumps `revision`
  // more than once — `update-epic` calls saveState() and then render() saves again — so an
  // event carrying only the final revision would make every intermediate one look like a write
  // the engine did not make, which is exactly the finding this log exists to produce.
  // `fromRevision` is the revision at entry, so the pair covers the half-open range
  // (fromRevision, revision] and the reader can subtract honestly.
  const from = before && Number.isInteger(before.revision) ? before.revision : 0;
  const rev = after && Number.isInteger(after.revision) ? after.revision : null;
  base.fromRevision = from;
  if (rev !== null) base.revision = rev;
  const ev = (kind, extra) => ({ ...base, kind, ...extra });

  const out = [];
  const b = byId(before);
  const a = byId(after);

  for (const [id, epic] of a) {
    const prev = b.get(id);
    if (!prev) {
      out.push(ev("epic-created", { epic: id, lane: epic.lane || null, status: epic.status || null }));
      continue;
    }
    if ((prev.status || null) !== (epic.status || null)) {
      out.push(ev("epic-status", {
        epic: id, from: prev.status || null, to: epic.status || null, lane: epic.lane || null,
      }));
    }
    if ((prev.lane || null) !== (epic.lane || null)) {
      out.push(ev("epic-lane", { epic: id, from: prev.lane || null, to: epic.lane || null }));
    }
    const pc = prev.claim ? prev.claim.session : null;
    const nc = epic.claim ? epic.claim.session : null;
    if (pc !== nc) {
      out.push(nc
        ? ev("epic-claimed", { epic: id, holder: nc, previousHolder: pc })
        : ev("epic-released", { epic: id, previousHolder: pc }));
    }
    for (const gate of ["gate1", "gate2"]) {
      const pv = prev.gateReview && prev.gateReview[gate] ? prev.gateReview[gate].verdict : null;
      const nv = epic.gateReview && epic.gateReview[gate] ? epic.gateReview[gate].verdict : null;
      if (pv !== nv && nv !== null) out.push(ev("gate-review", { epic: id, gate, verdict: nv }));
    }
    // A WITHDRAWAL is keyed on GROWTH of the append-only `withdrawnGateReviews`, never on a verdict
    // disappearing: a hand-edit that deletes `gate2` is not an engine withdrawal and must not be
    // logged as one — it stays visible as the out-of-band write it is.
    const pw = Array.isArray(prev.withdrawnGateReviews) ? prev.withdrawnGateReviews.length : 0;
    const nw = Array.isArray(epic.withdrawnGateReviews) ? epic.withdrawnGateReviews : [];
    for (const w of nw.slice(pw)) {
      out.push(ev("gate-withdrawn", { epic: id, gate: `gate${w && w.gate}` }));
    }
    // A RECONCILE VERDICT, keyed on the CONTENT of the may-invalidate link's verdict record — the
    // verdict, its amendments and the `superseded` record a correction moves the old one into — never
    // on `reconciledAt` alone: a correction stamped in the same millisecond as the verdict it replaces
    // carries the same stamp (second-resolution-timestamps-collide-on-fast-machines). A verdict that
    // REPLACED an earlier one is a correction.
    const prevLinks = Array.isArray(prev.links) ? prev.links : [];
    for (const l of Array.isArray(epic.links) ? epic.links : []) {
      if (!l || l.type !== "may-invalidate" || !l.reconciled || typeof l.reconciled !== "object") continue;
      const pl = prevLinks.find(x => x && x.type === "may-invalidate" && x.epic === l.epic);
      const was = pl && pl.reconciled && typeof pl.reconciled === "object" ? pl.reconciled : null;
      if (pl && JSON.stringify([pl.reconciled, pl.superseded]) === JSON.stringify([l.reconciled, l.superseded])) continue;
      out.push(ev("reconcile-recorded", {
        epic: id, detour: l.epic || null, verdict: l.reconciled.verdict || null, correction: !!was,
      }));
    }
    if ((prev.priority || null) !== (epic.priority || null)) {
      out.push(ev("epic-priority", { epic: id, from: prev.priority || null, to: epic.priority || null }));
    }
    if ((prev.reviewMode || null) !== (epic.reviewMode || null)) {
      out.push(ev("review-mode", { epic: id, from: prev.reviewMode || null, to: epic.reviewMode || null }));
    }
    const autonomyChange = autonomyDelta(prev.autonomy, epic.autonomy);
    if (autonomyChange) out.push(ev("epic-autonomy", { epic: id, ...autonomyChange }));
  }
  for (const id of b.keys()) if (!a.has(id)) out.push(ev("epic-removed", { epic: id }));

  // BY FRAME IDENTITY, NOT BY DEPTH. A depth comparison names the TOP frame, which is the wrong frame
  // whenever the one that left was buried, and it cannot see a write that removes one frame and adds
  // another. Each frame that appeared is a push; each that left is a removal.
  const depth = framesOf(after).length;
  const about = (f) => ({ epic: frameField(f, "pausedEpic"), detour: frameField(f, "spawnedDetour"), depth });
  for (const f of framesMissing(after, before)) out.push(ev("detour-push", about(f)));
  for (const f of framesMissing(before, after)) out.push(ev(removedKind(meta.verb), about(f)));

  // The REPO-WIDE dial; an epic's own override is logged in the loop above, under its epic.
  const pm = before ? (before.reviewMode || null) : null;
  const nm = after ? (after.reviewMode || null) : null;
  if (pm !== nm) out.push(ev("review-mode", { epic: null, from: pm, to: nm }));

  // Every OTHER profile field at every layer (verbosity, model per role, a lane's review) — the
  // epic and project `review` stay `review-mode` events above. One event per field that moved.
  for (const d of profileDeltas(before, after)) out.push(ev("profile-setting", d));

  const pa = before ? (before.active || null) : null;
  const na = after ? (after.active || null) : null;
  if (pa !== na) out.push(ev("active", { from: pa, to: na }));

  // The write happened and said nothing above — recorded anyway, so a revision the log never
  // saw means a write the engine did not make. Without this line an ordinary `--notes` append
  // would be indistinguishable from a hand-edit, and the out-of-band count would be noise.
  if (!out.length) out.push(ev("state-write", {}));
  return out;
}
