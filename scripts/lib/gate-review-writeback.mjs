// scripts/lib/gate-review-writeback.mjs
// Records an OpenSpec gate review's verdict durably against an epic. One-directional
// dependencies only.

import { KNOWN_GATE_NUMBERS, gateArtifacts, gateHasEvidence, escapeControls } from "./constants.mjs";
import { isInitialized, loadState, saveState } from "./state.mjs";
import { reportSave, STATE_UNCHANGED } from "./save-report.mjs";
import { parseFlags, requireFlagValues } from "./add-epic.mjs";
import { render } from "./render.mjs";
import { resolveCommits, unresolvedCommitsMessage } from "./git.mjs";
import { die } from "./command-exit.mjs";
import { currentArgv, errStream } from "./invocation.mjs";
import { recordArtifactDigests } from "./gate-artifact-evidence.mjs";
import { gate1ValidateRefusal } from "./openspec-validate.mjs";
import { recordedStopLines, tallyVerdict } from "./spend-guard.mjs";

/** What an AGENT may pass to `--verdict`. Exported so a test binds to the list itself rather
 *  than transcribing it, and deliberately NOT the same list as constants.mjs's
 *  STORABLE_GATE_VERDICTS: the engine additionally stores `ungated`, and admitting that value
 *  here would let the party whose work would otherwise be reviewed certify that no review
 *  happened. Two lists is the mechanism; one list with a comment is not. */
export const KNOWN_GATE_VERDICTS = ["pass", "fail"];

export function recordGateReview() {
  if (!isInitialized()) { die("conductor: run /pm:init first\n"); }
  const argv = currentArgv().slice(3);
  const id = argv[0] && !argv[0].startsWith("--") ? argv[0] : undefined;
  const f = parseFlags(id ? argv.slice(1) : argv);
  // Without an allowlist this command read the flags it happened to name and dropped every other
  // one in silence, so `--reviewr "x"` exited 0 and wrote nothing (#79's shape). That refusal is now
  // the pre-dispatch command-line check (lib/argv-surface.mjs)'s, made before dispatch from this verb's registry rows.
  // #149 — this command checked NO flag for a value, so a valueless `--reviewer` (and a blank
  // `--base-sha`) exited 0 with the evidence field simply absent from the recorded verdict.
  // One rule, read from the same registry the allowlist above is projected from.
  requireFlagValues("record-gate-review", f);
  const gate = typeof f.gate === "string" ? f.gate : (typeof f.gate === "number" ? String(f.gate) : undefined);
  const verdict = typeof f.verdict === "string" ? f.verdict : undefined;
  // Evidence as FIELDS, never as prose in a note. A recorded `a..b` on an epic that later
  // shipped `b..c` was byte-identical in the record to a review that covered everything, and
  // reviewer identity buried in a free-text note cannot be queried apart from any other remark.
  const reviewer = typeof f.reviewer === "string" ? f.reviewer : undefined;
  // RESOLVED before loadState(), on either gate and either verdict (gates-bind-to-verified-evidence
  // Decision 7): a range bound is stored as the FULL object name it named at this moment, so
  // `--head-sha HEAD` records the commit HEAD was, never the literal ref, and a bound that is not a
  // commit (`root`) refuses the whole invocation.
  const typedBase = typeof f["base-sha"] === "string" ? f["base-sha"] : undefined;
  const typedHead = typeof f["head-sha"] === "string" ? f["head-sha"] : undefined;
  let baseSha = typedBase, headSha = typedHead;
  // GATE 1's evidence (gh#177): the artifact PATHS the reviewer actually read. Repeatable, so it
  // arrives as an array; a single occurrence arrives as a string because parseFlags' repeatable
  // set is a global union and this normalizes either shape rather than trusting one.
  const artifacts = [].concat(f.artifact === undefined ? [] : f.artifact)
    .filter(v => typeof v === "string" && v.trim() !== "").map(v => v.trim());
  if (!id || !gate || !verdict) {
    die(
      "usage: conductor.mjs record-gate-review <epicId> --gate 1|2 --verdict pass|fail " +
      "[--artifact <path>]... [--base-sha <sha>] [--head-sha <sha>] [--reviewer \"<identity>\"]\n");
  }
  if (!KNOWN_GATE_NUMBERS.includes(gate)) {
    die(`conductor: --gate must be one of ${KNOWN_GATE_NUMBERS.join("|")}\n`);
  }
  if (!KNOWN_GATE_VERDICTS.includes(verdict)) {
    die(`conductor: --verdict must be one of ${KNOWN_GATE_VERDICTS.join("|")}\n`);
  }
  // A `pass` MUST carry the range it covered. Without it, `record-gate-review <id> --gate 2
  // --verdict pass` is one command with no evidence requirement at all, and a review of `a..b`
  // on an epic that later ships `b..c` is byte-identical in the record to one that covered
  // everything. (A Gate 2 `fail` carries its range too — refused below; only a Gate 1 `fail` may omit it.)
  // gh#177 — WHICH evidence a pass requires depends on WHICH GATE it is, because the two gates
  // review different things. Gate 2 reads an implementation range and must record it. Gate 1 is
  // the SPEC review and runs before the `openspec-apply-change` skill, so at the moment its verdict is truthful there
  // is no implementation range in existence: demanding one produced a field satisfiable only with
  // a value of the wrong kind, and 0.40.0's own Gate 1 duly recorded its ARTIFACT commits, which
  // every consumer reading `baseSha..headSha` as an implementation range then read as one.
  //
  // A PASS STILL CARRIES EVIDENCE — that rule is unchanged and is the reason this is not simply
  // "make the flags optional". Gate 1's evidence is `--artifact`; the sha pair remains ACCEPTED
  // there so that every invocation that worked before still works, and every verdict already
  // recorded still loads.
  let rangeOnGate1 = false;
  // A Gate 2 `fail` carries its range too (record-gate-review-fail-requires-shas). A failing
  // retrospective review still reviewed a range, and a fail with none was unqueryable: nothing could say
  // which work the verdict covered, or read it stale. Gate 1 fail keeps `--artifact` and is unchanged.
  // Verdicts already recorded without a range still load: this reads only the invocation, never the record.
  if (verdict === "fail" && gate === "2" && !gateHasEvidence({ baseSha, headSha })) {
    const missingEvidence = [];
    if (baseSha === undefined) missingEvidence.push("--base-sha");
    if (headSha === undefined) missingEvidence.push("--head-sha");
    die(
      `conductor: a gate 2 'fail' requires the commit range it covered — missing ` +
      `${missingEvidence.join(" and ")}. Gate 2 fail carries a range: record the range the reviewer ` +
      `actually read (a gate 1 'fail' may omit it).\n`);
  }
  if (verdict === "pass") {
    const hasRange = gateHasEvidence({ baseSha, headSha });
    if (gate === "2" && !hasRange) {
      const missingEvidence = [];
      if (baseSha === undefined) missingEvidence.push("--base-sha");
      if (headSha === undefined) missingEvidence.push("--head-sha");
      die(
        `conductor: a gate 2 'pass' requires the commit range it covered — missing ` +
        `${missingEvidence.join(" and ")}. Record the range the reviewer actually read.\n`);
    }
    if (gate === "1" && !hasRange && !artifacts.length) {
      die(
        "conductor: a gate 1 'pass' requires the artifacts it reviewed — missing --artifact " +
        "<path> (repeatable). Gate 1 is the SPEC review and runs before any code exists, so its " +
        "evidence is the proposal, design, specs and tasks the reviewer actually read " +
        "(a 'fail' may omit it).\n");
    }
    // RECORDED, then said out loud. A range on a gate 1 verdict is not refused — refusing it
    // would break every invocation that predates this change, and the record would be lost
    // rather than corrected — but it is the wrong KIND of evidence for a spec review, and
    // `integrity`'s `verdict-range-omits-cited-commits` arm reads gate 1's range exactly as it
    // reads gate 2's.
    if (gate === "1" && hasRange && !artifacts.length) rangeOnGate1 = true;
  }
  // Resolution AFTER the evidence refusals (which read only whether a bound was supplied, so a pass
  // missing one is still told which) and BEFORE the gate 1 range notice, so nothing says "recorded"
  // for an invocation that is about to be refused.
  const bounds = [typedBase, typedHead].filter(v => v !== undefined);
  if (bounds.length) {
    const { resolved, unresolved } = resolveCommits(bounds);
    if (unresolved.length) {
      die(unresolvedCommitsMessage(unresolved, "--base-sha/--head-sha"));
    }
    if (typedBase !== undefined) baseSha = resolved.get(typedBase);
    if (typedHead !== undefined) headSha = resolved.get(typedHead);
  }
  if (rangeOnGate1) {
    errStream().write(
      `conductor: recorded — but ${baseSha}..${headSha} is an IMPLEMENTATION range on a gate 1 ` +
      "verdict, and every consumer that reads that field treats it as one. Gate 1 reviews " +
      "artifacts by path: --artifact <path> (repeatable) is the evidence a spec review has.\n");
  }
  const state = loadState();
  const epic = state.epics.find(e => e.id === id);
  if (!epic) { die(`conductor: epic '${escapeControls(id)}' not found\n`); }
  // gh#243 — a Gate 1 PASS is refused while the change it names fails `openspec validate --strict`. Two sessions
  // piped validate through `tail -1` (exit status = tail's, failure hidden) and recorded a pass against a spec that
  // did not validate. The engine asks, unpiped, and reads the exit status. A `fail` is never refused (it is evidence
  // of a failed review), and where validate cannot be run the question is not asked (see openspec-validate.mjs).
  if (gate === "1" && verdict === "pass") {
    const invalid = gate1ValidateRefusal(artifacts, id);
    if (invalid !== null) { die(invalid); }
  }
  // Normalized, not strict: an epic with no lane is openspec-lane everywhere else, and
  // refusing it a verdict here would leave it permanently unable to satisfy the archive
  // gate that (also normalizing) binds it.
  // #163 — NO LANE REFUSAL. A verdict is recordable wherever a review actually happened.
  //
  // `set-review-mode` is lane-agnostic and its own table names "a Superpowers task review", so pm
  // told every lane to run reviews and could record the verdict for exactly one of them. The
  // consequences were 0.27.0's own defects displaced by one lane: `--base-sha`/`--head-sha` became
  // prose in `--notes`, which nothing compares, so a non-openspec verdict could never read stale;
  // `integrity` keys off `gateReview` and could not see it; and silence was indistinguishable from
  // reviewed-and-clean. This release's own Gate 2 — two fresh-context reviewers, a real commit
  // range, one Important finding — was unverifiable prose for exactly this reason.
  //
  // THE ARCHIVE GATE IS UNCHANGED and stays openspec-only (archive-gate.mjs). Recording evidence
  // where a review happened must not create an obligation where none existed: a claude-code epic
  // with no verdict archives exactly as it always has. Asserted by conductor-36.

  epic.gateReview = epic.gateReview && typeof epic.gateReview === "object" ? epic.gateReview : {};
  const entry = { verdict, reviewedAt: new Date().toISOString() };
  if (baseSha !== undefined) entry.baseSha = baseSha;
  if (headSha !== undefined) entry.headSha = headSha;
  // In the ORDER GIVEN, and stored as bare paths. Accepted on gate 2 as well as gate 1: a
  // reviewer who also names the artifacts they read has recorded something true, and refusing it
  // there would be a second rule for a field that means the same thing on both gates. What
  // differs between the gates is what a PASS requires, which is decided above and nowhere else.
  if (artifacts.length) entry.artifacts = artifacts;
  // gh#198 — GATE 1 ONLY: a digest of what each artifact CONTAINED when the reviewer read it, computed
  // here by the engine (never supplied), so amending a reviewed artifact reads the verdict stale. `artifacts`
  // above stays a list of PATHS — every reader of it filters strings — and the digests ride beside it.
  // Gate 2's evidence is the commit range, which has its own staleness; hashing artifacts there would make
  // an optional note a gate on archiving. An artifact unreadable now gets no digest and is said so: its
  // edits will read `unverifiable`, never stale, which is the only honest reading of a file never seen.
  if (gate === "1" && artifacts.length) {
    const { digests, unreadable } = recordArtifactDigests(artifacts);
    if (digests.length) entry.artifactDigests = digests;
    if (unreadable.length) {
      errStream().write(
        // A COUNT, never a path: Gate 1 renders an artifact count and no surface may echo a path (the
        // governed-input sweep declares `--artifact` notRendered). Re-running the same verb after the file
        // exists records its digest.
        `conductor: no content digest recorded for ${unreadable.length} of ${artifacts.length} artifact(s) — ` +
        "not a readable file, so later edits to them will read unverifiable rather than stale.\n");
    }
  }
  if (reviewer !== undefined) entry.reviewer = reviewer;

  // Supersede, never destroy. This write used to replace the entry wholesale, so the `ungated`
  // record the archive-drift heal writes — the record that an epic reached `archived` with no
  // review — was erased by the very verdict that supersedes it, and "the superseded entry MUST
  // remain readable" had no writer anywhere in the engine.
  //
  // ONE nested record, not a chain: the prior entry's own `superseded` is dropped rather than
  // carried down. A growing verdict history is a different capability, and an unbounded nest
  // would make the record's depth a function of how many times a gate was re-recorded.
  const prior = epic.gateReview[`gate${gate}`];
  if (prior && typeof prior === "object") {
    const kept = { ...prior };
    delete kept.superseded;
    entry.superseded = kept;
  }
  epic.gateReview[`gate${gate}`] = entry;
  // spend-budget-and-stuck-loop-guard D1: the round tally, in the SAME saveState as the verdict and
  // whether or not any limit is configured. This is `epic.gateRounds`' ONLY writer (call-site sweep
  // 1.3): the withdrawal and the archive-drift heal write `gateReview` and leave the tally alone.
  tallyVerdict(epic, gate, verdict, entry.reviewedAt);

  const saved = saveState(state);
  render();
  reportSave(saved, {
    changed: `conductor: recorded gate ${gate} review '${escapeControls(verdict)}' for '${escapeControls(id)}'`,
    unchanged: `conductor: '${escapeControls(id)}' already carried this exact gate ${gate} verdict — ${STATE_UNCHANGED}`,
  });
  // The verdict is evidence and is NEVER refused because a guard is tripped. When the accepted verdict leaves
  // the epic's recorded rounds signal tripped, say STOP on stderr, AFTER the success line. Exit stays 0: the
  // write succeeded. State only — this path reads no ledger file (spec: "The verdict path reads no ledger").
  const stop = recordedStopLines(state, id);
  if (stop.length) errStream().write(stop.map(escapeControls).join("\n") + "\n");
}
