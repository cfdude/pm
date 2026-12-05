// The DECLARED judgments of the per-interpolation output sweep (output-interpolations.mjs): every
// interpolation the mechanical rules cannot classify, with the class it was judged and why.
//
// TWO FORMS, and the difference is the point (Gate 2 U2-I1):
//   x(file, fn, { "<expression>": <occurrences> }, class, why) — EXACT expressions inside one top-level
//     declaration, each with the number of times it occurs there. A judgment is a claim about the values
//     its reason names, so it names them: a new interpolation in the same declaration is UNCLASSIFIED, a
//     second copy of a judged expression is EXCESS, and a removed one is STALE — all three fail the suite.
//   j(file, fn, ALL, class, why) — a WHOLE declaration, allowed only for the classes in
//     FUNCTION_WIDE_CLASSES: `sink-flow` (every line it builds is joined through a line sink, so no value
//     it interpolates can print raw) and `json` (its whole output is one JSON document). Any other class
//     judged function-wide is reported WIDE. Before this narrowing, 103 of 152 judgments covered a whole
//     function, and a raw `held.session` in claim() or a raw title in supersedeAmended() passed the sweep.
// Classes: sink-flow (reaches a line sink downstream), passthrough (text composed and swept where it was
// built), engine (numbers, registry and vocabulary values, validated values, engine paths, versions and
// shas), json (one JSON document), escaped, not-output (builds no printed text), justified.
export const JUDGED = [];
const file = (f) => (f === "conductor.mjs" ? "scripts/conductor.mjs" : `scripts/lib/${f}`);
const ALL = /.*/;
const j = (f, fn, re, cls, why) => JUDGED.push({ file: file(f), fn, re, class: cls, why });
const x = (f, fn, exprs, cls, why) => {
  for (const [exact, count] of Object.entries(exprs)) JUDGED.push({ file: file(f), fn, exact, count, class: cls, why });
};

// ── line-sink flow, and the first judgments of each sink's neighbours
j("briefing.mjs", "specSyncBlock", ALL, "sink-flow", "the spec-sync block's lines (handoff-demand-blind-spots D6): its only consumers are buildBrief's L (joined through L.map(escapeControls)) and renderVerb(), which joins them through lines.map(escapeControls); header names are JSON-quoted");
j("briefing.mjs", "buildBriefParts", ALL, "sink-flow", "every line is pushed onto L and escaped by escapeControls where `plain` and `parts` are assembled at buildBriefParts return");
j("briefing.mjs", "BRIEF_REMEDIES", ALL, "sink-flow", "each render() result is pushed onto buildBrief's L (briefRemedy) or its trackerLines, which join L's sink; ids in commands go through printedId/asCode");
j("render.mjs", "render", ALL, "sink-flow", "every PROJECT.md line is pushed onto md, joined through md.map(escapeControls); cells additionally through tableRow's escapeTableCell");
x("render.mjs", "tableRow", {
  "cells.map(escapeTableCell).join(\" | \")": 1,
}, "escaped", "each cell through escapeTableCell");
x("render.mjs", "normalizeForDiffSummary", {
  "out.slice(0, afterHeading)": 1,
  "out.slice(end)": 1,
}, "not-output", "slices PROJECT.md text for a diff comparison; prints nothing");
x("render.mjs", "writeRenderStampLocked", {
  "JSON.stringify(stamp, null, 2)": 1,
}, "not-output", "the render stamp's file body — an ISO timestamp, a revision number and an mtime. It was automatically `not-output` while it sat inside the fs.writeFileSync the sweep recognises; task 1.3 moved the write onto the store, so the sink is no longer visible to the scanner and the judgment has to be explicit");
x("state.mjs", "seedCreationFields", {
  "EPIC_ID_FORMAT.source": 1,
}, "engine", "InvalidEpicIdError's message (the scanner attributes the class to the declaration before it): the engine's own id regex source; the id itself is escaped");
x("project-identity.mjs", "projectNameError", {
  "[...name].length": 1,
}, "engine", "a character count in the refusal text (project-boards 8.3), a number");
x("set-project.mjs", "applyProject", {
  "message": 1,
}, "passthrough", "refuse()'s `${message} Nothing was written.`: every caller passes a literal or text it escaped where it built it (the unknown --unset value goes through escapeControls(JSON.stringify(u)))");
x("set-project.mjs", "applyProject", {
  "field": 4,
}, "engine", "a registry field name from FIELDS (`name` or `key`), never caller text");
x("set-project.mjs", "applyProject", {
  "err": 2,
}, "engine", "projectNameError()/projectKeyError()'s own fixed refusal text; it embeds only a character count");
x("set-project.mjs", "applyProject", {
  "u": 1,
}, "engine", "an --unset value already checked against FIELDS (Object.hasOwn) before the loop that prints it, so it is `name` or `key`");
x("set-project.mjs", "setProject", {
  "r.message": 1,
}, "passthrough", "applyProject()'s refusal text, composed and escaped where it was built, printed through die()");
x("set-project.mjs", "setProject", {
  "state.projectKey": 1,
}, "engine", "the stored project key, which applyProject() validated against /^[A-Z]{2,3}$/ before saving");
x("set-project.mjs", "setProject", {
  "now": 2,
}, "escaped", "`now` is built from escapeControls(JSON.stringify(name)) and the validated key");
x("set-project.mjs", "setProject", {
  "r.notes.length ? r.notes.map(escapeControls).join(\"; \") + \" — \" : \"\"": 1,
}, "escaped", "each note through escapeControls");
x("epic-number.mjs", "epicKey", {
  "key": 1,
  "epic.number": 1,
}, "engine", "the display key `PM-256` (project-boards 8.1): `key` is a validated project key (/^[A-Z]{2,3}$/, tested on the line above) and `epic.number` a positive safe integer (tested by validNumber on the same return), so neither can carry a control character");
x("state.mjs", "recordEngineSave", {
  "JSON.stringify(stamp, null, 2)": 1,
}, "not-output", "the same render-stamp file body writeRenderStamp writes, with `lastSave: {revision, mtimeMs}` added — numbers and the stamp's own fields, written through the store, never printed");
j("integrity.mjs", "CHECKS", ALL, "sink-flow", "every finding detail is printed only by formatIntegrity(), whose L joins through L.map(escapeControls); runIntegrity's sole caller is integrity(). Ids in commands go through printedId/orNoRemedy/asCode/commandValue, and the secondary tracker's shellQuote(t.repo) is reached only when CONTROL_CHARACTER.test(t.repo) is false");
j("integrity.mjs", "recordedShas", ALL, "sink-flow", "`where` labels (gate1/gate2 + engine key) feed CHECKS details only");
x("integrity.mjs", "integrity", {
  "formatIntegrity(report)": 1,
}, "escaped", "formatIntegrity() returns the sink-joined report");
x("integrity.mjs", "integrity", {
  "down.join(\", \")": 1,
}, "engine", "CHECKS ids of the checks that could not run (Gate 2 C1) — registry vocabulary");
x("integrity.mjs", "unavailableReason", {
  "e.status": 1,
  "code": 1,
  "msg": 1,
}, "sink-flow", "a thrown failure's reason, printed only inside formatIntegrity()'s L.map(escapeControls) (Gate 2 C1)");
x("briefing.mjs", "specSyncUnavailable", {
  "e.status": 1,
}, "engine", "a process exit status number; the composed reason is escapeControls()d before it is returned (Gate 2 C1)");
j("rules.mjs", "rulesBlock", ALL, "sink-flow", "the managed block's lines join through lines.map(escapeControls)");
j("rules.mjs", "closedItemStep", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (pmCmd also names a platform-vocabulary command prefix)");
j("rules.mjs", "gateProcedureLines", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (pmCmd also names a platform-vocabulary command prefix)");
j("rules.mjs", "intakeLines", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (pmCmd also names a platform-vocabulary command prefix)");
j("rules.mjs", "inwardListStep", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (pmCmd also names a platform-vocabulary command prefix)");
j("rules.mjs", "registrationStep", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (pmCmd also names a platform-vocabulary command prefix)");
j("rules.mjs", "reportingLines", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (pmCmd also names a platform-vocabulary command prefix)");
j("rules.mjs", "watermarkStep", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (pmCmd also names a platform-vocabulary command prefix)");
j("rules.mjs", "pmCmd", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (pmCmd also names a platform-vocabulary command prefix)");
j("constants.mjs", "mirroredEpicIdPrefix", ALL, "sink-flow", "used only by rules.mjs registrationStep, inside the rules block sink; the scope is slugged");
x("rules.mjs", "secondaryTrackerKey", {
  "entry.system": 2,
  "entry.repo": 1,
  "entry.projectKey": 1,
}, "not-output", "a match key for upsert/remove; never printed");
x("rules.mjs", "writeRules", {
  "name": 5,
  "row.heading": 1,
  "platform": 3,
  "existing.slice(0, end)": 1,
  "block.split(\"\\n\").join(\"\\r\\n\")": 1,
  "block": 1,
}, "engine", "`name` is the rules file basename from PLATFORM_RULES_CHAIN, `platform` a validated vocabulary value; `block` is rulesBlock()'s sink-joined text written to the file; `existing.slice(0, end)` is the rules file's own text outside the managed block, written back as it was; `row.heading` is a CONDITIONAL_SECTIONS heading, the engine's own section vocabulary, printed by the appearance notice (gh-cfdude-pm-248 D5)");
x("spend-guard-verbs.mjs", "refreshConditionalSections", {
  "noun": 1,
}, "engine", "the literal 'section' or 'sections' (gh-cfdude-pm-248 D4); the section names beside it go through escapeControls");
x("rules.mjs", "rulesBlockAmbiguousMessage", {
  "shown": 2,
  "m.line": 1,
  "m.kind": 1,
}, "engine", "shown is the engine's own rules file path relative to ROOT; marker line numbers and kinds are engine-derived");
x("rules.mjs", "rulesBlockArrangement", {
  "file": 1,
}, "engine", "the engine's own rules file path");
x("releases.mjs", "releaseShow", {
  "rel.id": 1,
  "rel.intent": 1,
  "a.via": 1,
  "a.was": 1,
}, "sink-flow", "pushed onto out, printed through out.map(escapeControls)");
x("claims.mjs", "owners", {
  "formatOwners(rows)": 1,
}, "escaped", "formatOwners() returns its L through L.map(escapeControls)");
x("claims.mjs", "owners", {
  "jsonText({ quiescent: rows.length === 0, claims: rows }, null, 2)": 1,
}, "json", "--json: the whole stdout is one JSON document");
j("verify-specs.mjs", "danglingBlock", ALL, "sink-flow", "spread into verify-specs' L, joined through L.map(escapeControls)");
x("verify-specs.mjs", "verifySpecs", {
  "formatHeaderCandidates(headerCandidates(state, absRoot))": 1,
  "formatSpecCoverage(specCoverage(state, absRoot))": 1,
}, "escaped", "formatHeaderCandidates/formatSpecCoverage return sink-joined text");
x("activity-report.mjs", "activity", {
  "formatReport(report, { enabled: state ? activityEnabled(state) : null })": 1,
}, "escaped", "formatReport() returns its L through L.map(escapeControls)");
x("activity-report.mjs", "activity", {
  "jsonText({ enabled: state ? activityEnabled(state) : null, ...report }, null, 2)": 1,
}, "json", "--json: one JSON document");
x("activity-report.mjs", "activity", {
  "e.message": 1,
}, "passthrough", "a StateUnreadableError: its reason is escaped where readStateFile() builds it");
x("activity-report.mjs", "hrs", {
  "(ms / HOUR).toFixed(1)": 1,
}, "engine", "a number");
j("dependency-order.mjs", "dependencyNotes", ALL, "sink-flow", "notes are printed only by render() (md) and buildBrief() (L), both line sinks");
j("dependency-order.mjs", "blockedWithoutDependsOnNote", ALL, "sink-flow", "a BRIEF_REMEDIES entry and a dependencyNotes() note — brief and PROJECT.md sinks only; its command's id goes through printedId");
j("epic-progress.mjs", "bar", ALL, "sink-flow", "bar() is called only by render() and buildBrief(), both line sinks");
j("epic-progress.mjs", "orderQueueWithDependencies", ALL, "sink-flow", "its notes are printed only by buildBrief()'s L");
x("active-pointer.mjs", "staleMarker", {
  "d": 1,
}, "engine", "a day count; staleMarker() feeds render/brief sinks");
j("constants.mjs", "gateSummary", ALL, "sink-flow", "called only by gateTableRows(), printed only by render() and buildBrief()");
j("archive-gate.mjs", "gateTableRows", ALL, "sink-flow", "rows printed only by render() and buildBrief()");
j("cross-spec-review.mjs", "crossSpecLine", ALL, "sink-flow", "printed only by render(), buildBrief() and releaseShow()'s out — all line sinks");
j("disposition.mjs", "correctionMarking", ALL, "sink-flow", "printed only by render() and buildBrief()");
j("disposition.mjs", "correctionNote", ALL, "sink-flow", "printed only by render() and buildBrief()");
x("constants.mjs", "releaseLine", {
  "s.members": 1,
}, "engine", "a count (its id is escaped)");
x("detour-stack.mjs", "dropDetour", {
  "orNoRemedy(() => \"`pop-detour`\")": 1,
}, "engine", "a literal verb name inside orNoRemedy's code span — the no-frame refusal points at the resume verb; every other value the refusal quotes goes through escapeControls at the interpolation");
x("autonomy.mjs", "grantLabel", {
  "grant.category": 1,
}, "passthrough", "a grant's identity; its ONE printing consumer is setAutonomy()'s re-arm report, which wraps each label in escapeControls() at the print site — liveGrants() reads the label only for its is-it-named test");
j("links.mjs", "epicReferences", ALL, "sink-flow", "`where` labels are printed by integrity (sink) and by remove-epic, which escapes its citation (Gate 2 T-S2) and the stripped-holder list");
x("constants.mjs", "withdrawnGate", {
  "n": 1,
}, "engine", "a gate number");

// ── engine-composed: numbers, registry and vocabulary values, validated values, engine paths/versions/shas
x("conductor.mjs", "runInvocation", {
  "pluginVersion() || \"unknown\"": 1,
  "platform": 1,
}, "engine", "the engine's shipped version and a validated platform (its install directory is escaped: a self-hosted checkout engine lives in the workspace, Gate 2 W-I1)");
x("conductor.mjs", "runInvocation", {
  "rulesTarget(resolvePlatform({ platform: declared }, loadState()), engineRoot())": 1,
}, "justified", "rules-target prints ONE machine-read path (evals/observe.py opens it); escaping would name a different file. It is the rules file under the harness's CLAUDE_PROJECT_DIR");
x("conductor.mjs", "runInvocation", {
  "verdict.message": 1,
}, "passthrough", "an argv-surface refusal, whose caller tokens are escaped where it is built");
x("activity-log.mjs", "setActivityLog", {
  "arg": 2,
}, "engine", "arg is validated on|off before this line (activityDir() is escaped: it sits under CLAUDE_PROJECT_DIR, a governed value, Gate 2 W-I1)");
// ── token-spend-tracking-per-epic ─────────────────────────────────────────────────────────────────
// [group 3] the switch and the timeline
x("spend-tracking.mjs", "setSpendTracking", {
  "arg": 4,
}, "engine", "arg is validated on|off before these lines (token-spend-tracking-per-epic; the same shape as setActivityLog above); the main tree's path in the refusals is escaped");
// ── developer-session-log
x("dev-log.mjs", "setDevLog", {
  "arg": 4,
}, "engine", "arg is validated on|off before these lines (the same shape as setSpendTracking above); the main tree's path in the refusals is escaped");
x("set-boards.mjs", "setBoards", {
  "arg": 1,
}, "engine", "arg is validated on|off before this line (project-boards; the same shape as setSpendTracking above)");
x("dev-log-capture.mjs", "keyOf", {
  "e.messageId": 1,
  "e.sessionId": 1,
  "e.at": 1,
}, "not-output", "an in-memory de-duplication key built from a stored entry's identifiers; it is compared and never printed");
x("dev-log-capture.mjs", "appendDevLog", {
  "fresh.map((e) => JSON.stringify(e)).join(\"\\n\")": 1,
}, "not-output", "devlog.jsonl's file BODY, one JSON object per line built from the stored-entry allowlist");
j("dev-log-report.mjs", "featuresLine", ALL, "sink-flow", "called only inside renderDevLog's L.push(...), which returns L.map(escapeControls)");
x("dev-log-report.mjs", "buildSessions", {
  "notInLedger": 1,
}, "engine", "a count of messages (a number the engine computed) inside a fixed phrase");
x("dev-log-report.mjs", "renderDevLog", {
  "k": 1,
}, "sink-flow", "a tool name from the log, interpolated into the `tools` string that is pushed onto L and returned through L.map(escapeControls)");
x("dev-log-report.mjs", "renderDevLog", {
  "n(v)": 1,
}, "engine", "a byte count formatted with toLocaleString");
x("dev-log-report.mjs", "devLogVerb", {
  "ingestInfo.reason": 1,
  "log.corrupt": 1,
  "[...lines, ...extra.map(escapeControls)].join(\"\\n\")": 1,
}, "escaped", "renderDevLog() returns lines already through L.map(escapeControls), the extra lines are mapped through escapeControls here, and ingestInfo.reason is one of ingestForReport's fixed phrases");
x("dev-log-report.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "each call site's message, which escapes any stored or typed value where it is built");
x("dev-log-report.mjs", "devLogVerb", {
  "reportFlags.join(\", --\")": 1,
  "flag": 1,
  "r.reason": 1,
}, "engine", "registry flag names and the engine's own reason word (absent|unreadable); the typed value in the refusal beside `flag` is escaped");
x("dev-log-report.mjs", "devLogVerb", {
  "jsonText(report, null, 2)": 2,
}, "json", "--json: the whole stdout is one JSON document");
j("spend-analysis.mjs", "RULES", ALL, "sink-flow", "every rule's describe/evidence/recommend text is consumed only by renderAnalysis(), whose L is returned through L.map(escapeControls), and by --json, which is one JSON document; agent ids and marker values are stored text and reach no other sink; the one epic id in a printed command goes through orNoRemedy(printedId())");
x("spend-analysis.mjs", "pct", {
  "(x * 100).toFixed(1)": 1,
}, "engine", "a share the engine computed, formatted with toFixed");
x("spend-analysis.mjs", "buildTrend", {
  "releases.reduce((s, r) => s + r.epics, 0)": 1,
}, "engine", "a count of epics the engine computed, inside the fixed `insufficient data` phrase");
x("decision-log.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "each call site's message, which escapes any typed or stored value where it is built");
x("decision-log.mjs", "recordDecision", {
  "flag": 3,
  "[...text].length.toLocaleString(\"en-US\")": 1,
  "DECISION_TEXT_MAX.toLocaleString(\"en-US\")": 1,
  "main.reason": 1,
  "n": 1,
}, "engine", "registry flag names (what|why|alternative|reason|since|until), a character or decision count formatted with toLocaleString, the engine's reason word (absent|unreadable) and the decision number the engine assigned");
x("decision-log.mjs", "recordDecision", {
  "notes": 1,
}, "escaped", "the `update-epic <id> --notes` command built by orNoRemedy(printedId()), which shell-quotes the id or prints the no-remedy message");
x("decision-log.mjs", "withdraw", {
  "stray.join(\", --\")": 1,
  "n": 3,
}, "engine", "registry flag names of the refused decision fields, and a decision number validated as a positive whole number");
x("decision-log.mjs", "renderDecisionLines", {
  "(d.cost.coverage * 100).toFixed(1)": 1,
}, "engine", "a share the engine computed, formatted with toFixed");
x("decision-log.mjs", "decisionsVerb", {
  "main.reason": 1,
}, "engine", "the engine's own reason word (absent|unreadable)");
x("decision-log.mjs", "decisionsVerb", {
  "jsonText({ epic: epicId, tracking: { enabled }, decisions: entries, note: NOT_CAUSAL }, null, 2)": 1,
}, "json", "--json: the whole stdout is one JSON document");
x("decision-log.mjs", "decisionsVerb", {
  "epicId": 1,
}, "sink-flow", "an epic id the record holds, pushed onto L and written through L.map(escapeControls)");
x("spend-analysis.mjs", "renderAnalysis", {
  "l": 1,
}, "escaped", "a line renderDecisionLines() already returned through escapeControls, indented");
x("spend-analysis.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "each call site's message, which escapes any typed or stored value where it is built");
x("spend-analysis.mjs", "classes", {
  "n(t.input)": 1,
  "n(t.cacheCreation)": 1,
  "n(t.cacheRead)": 1,
  "n(t.output)": 1,
  "n(t.work)": 1,
  "n(t.total)": 1,
}, "engine", "token counts formatted with toLocaleString");
x("spend-analysis.mjs", "renderAnalysis", {
  "s.epic": 1,
  "s.release": 1,
}, "sink-flow", "the scope's epic or release id, pushed onto L and returned through L.map(escapeControls)");
x("spend-analysis.mjs", "spendAnalysis", {
  "r.reason": 1,
  "ingestInfo.rowsAdded": 1,
  "ledger.corrupt": 1,
}, "engine", "the engine's own reason word (absent|unreadable) and counts");
x("spend-analysis.mjs", "spendAnalysis", {
  "ingestInfo.ran ? `+${ingestInfo.rowsAdded} message(s)` : ingestInfo.reason": 1,
}, "sink-flow", "an `extra` line handed to renderAnalysis, which returns every line through L.map(escapeControls); ingestInfo.reason is one of ingestForReport's fixed phrases");
x("spend-analysis.mjs", "spendAnalysis", {
  "jsonText(empty, null, 2)": 1,
  "jsonText(out, null, 2)": 1,
}, "json", "--json: the whole stdout is one JSON document");
x("spend-analysis.mjs", "spendAnalysis", {
  "renderAnalysis(empty).join(\"\\n\")": 1,
  "renderAnalysis(out, { extra }).join(\"\\n\")": 1,
}, "escaped", "renderAnalysis() returns its lines already through L.map(escapeControls)");
x("spend-tracking.mjs", "TIMELINE", {
  "ARTIFACT.SPEND_PREFIX": 1,
}, "engine", "a LOGICAL artifact-name prefix handed to the store, never a path");
x("spend-tracking.mjs", "appendTimeline", {
  "JSON.stringify(entry)": 1,
}, "not-output", "the timeline's file BODY — one JSON object per line, handed to the store");
// [group 2] the ledger's files and the transcript reader
x("spend-ledger.mjs", "writeAtomic", {
  "file": 1,
  "process.pid": 1,
  "Date.now()": 1,
}, "not-output", "a temp file NAME handed to fs, renamed over the ledger file");
x("spend-ledger.mjs", "ingestLocked", {
  "JSON.stringify(markers)": 2,
  "JSON.stringify(cursor)": 2,
}, "not-output", "the ledger files' BODIES (rows.jsonl, markers.json, cursor.json), written with fs and never printed");
x("spend-reader.mjs", "transcriptDirs", {
  "encoded": 1,
}, "not-output", "a directory-name PREFIX matched against a listing, never printed");
// [group 4] the report and the verb
j("spend-report.mjs", "parts", ALL, "sink-flow", "called only inside renderReport's lines.push(...), which returns lines.map(escapeControls)");
j("spend-report.mjs", "dim", ALL, "sink-flow", "called only inside renderReport's lines.push(...), which returns lines.map(escapeControls)");
x("spend-command.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "each call site's message, which escapes any stored or typed value where it is built");
x("spend-command.mjs", "iso", {
  "flag": 1,
}, "engine", "the registry's flag name (since / until); the typed value is escaped");
x("spend-command.mjs", "bytes", {
  "n.toLocaleString(\"en-US\")": 1,
}, "engine", "a byte count");
x("spend-command.mjs", "spend", {
  "reportFlags.join(\", --\")": 1,
}, "engine", "registry flag names");
x("spend-command.mjs", "spend", {
  "renderReport(report, { ingestLines: ingestLines(ingestInfo, ledger, tree, enabled) }).join(\"\\n\")": 1,
}, "escaped", "renderReport() returns its lines through lines.map(escapeControls)");
x("spend-command.mjs", "spend", {
  "jsonText(report, null, 2)": 1,
}, "json", "--json: the whole stdout is one JSON document");
x("activity-log.mjs", "segmentName", {
  "at.toISOString().replace(/[:.]/g, \"-\")": 1,
}, "not-output", "a segment file name");
x("activity-log.mjs", "appendEvents", {
  "ARTIFACT.ACTIVITY_PREFIX": 2,
  "newest": 1,
  "target": 1,
}, "engine", "LOGICAL artifact names, never paths: the segment the store's listing says is newest, and the one chosen for this append (a store with no paths has no path to interpolate)");
x("activity-log.mjs", "appendEvents", {
  "events.map(e => JSON.stringify(e)).join(\"\\n\")": 1,
}, "not-output", "the log segment's file BODY — one JSON object per line, handed to the store rather than to an appendFileSync the sweep would classify on its own");
x("activity-log.mjs", "diffEvents", {
  "w && w.gate": 1,
}, "not-output", "an event field of a JSON-lines activity segment");
x("add-epic.mjs", "addEpic", {
  "EPIC_ID_FORMAT.source": 1,
  "lane": 1,
  "status": 1,
}, "engine", "the id-format regex source; lane and status are validated against KNOWN_LANES/KNOWN_STATUSES before");
x("add-epic.mjs", "addEpic", {
  "e.message": 2,
  "perr": 1,
}, "passthrough", "parseStoryFlags / parseLinkFlags / parentError messages, each escaping the values it quotes where it is built");
x("add-epic.mjs", "addEpic", {
  "trackerKeyRefusal(hit, { externalUrl, externalId })": 1,
}, "passthrough", "tracker-dedup.mjs's refusal: every value it quotes is escaped (or printedId'd) where it is built");
x("add-epic.mjs", "planHierarchy", {
  "jsonText(plan)": 1,
}, "json", "the plan is one JSON document");
x("add-epic.mjs", "requireFlagValues", {
  "err": 1,
}, "passthrough", "valuelessFlagError()'s message: registry flag names, the token quoted by flagInValuePositionMessage");
x("add-epic.mjs", "valuelessFlagError", {
  "flag": 1,
  "requires": 1,
}, "engine", "registry flag names and requirement text");
x("constants.mjs", "flagInValuePositionMessage", {
  "flag": 2,
  "requires": 1,
}, "engine", "registry flag name and requirement text (the token is escaped)");
x("add-many.mjs", "addMany", {
  "EPIC_ID_FORMAT.source": 1,
  "allowedKeys.join(\", \")": 1,
  "k": 2,
}, "engine", "the id-format source and the batch key allowlist; k is filtered to allowedKeys before, and in the release-planning-taxonomy check it walks a fixed list of planning key names");
x("add-many.mjs", "addMany", {
  "trackerKeyRefusal(hit, candidate, { inBatch: claimed.includes(hit.holder) })": 1,
}, "passthrough", "tracker-dedup.mjs's refusal: every value it quotes is escaped (or printedId'd) where it is built");
x("add-many.mjs", "addMany", {
  "where": 1,
}, "escaped", "where is `epic '${escapeControls(e.id)}'`, escaped where it is built on the line above its use");
x("add-many.mjs", "batchLink", {
  "where": 8,
  "shown": 7,
}, "escaped", "where is built by addMany through escapeControls(e.id); shown is escapeControls(JSON.stringify(raw)) at the top of batchLink");
x("add-many.mjs", "addMany", {
  "msg": 1,
}, "passthrough", "die(): every caller escapes the values it quotes");
x("archive-gate.mjs", "blockedDelivered", {
  "o.detail": 1,
}, "passthrough", "o.detail is a DELIVERED_OBLIGATIONS detail, escaped where it is built");
x("archive-gate.mjs", "DELIVERED_OBLIGATIONS", {
  "summary.outstanding": 1,
  "summary.claimed": 1,
}, "engine", "task counts from the source's checkboxes (esc() is resolved by the sweep as escapeControls, not judged)");
x("archive-gate.mjs", "deliveredArchiveInvocation", {
  "f": 1,
}, "engine", "carry flags from obligationArchiveFlags(): engine placeholders");
x("archive-gate.mjs", "dispositionInvocation", {
  "outcomes.join(\"|\")": 1,
  "echoed.join(\" \")": 1,
  "template": 1,
  "f": 1,
}, "engine", "AGENT_OUTCOMES vocabulary, the engine template, engine carry placeholders, and echoed tokens that echoedTokens() shell-quoted after replacing any control-character value with a placeholder");
x("archive-gate.mjs", "gateRemedy", {
  "base": 1,
  "head": 1,
}, "engine", "base/head are engine placeholders (`<sha>`, REPLACING constants)");
x("archive-gate.mjs", "outstandingSummary", {
  "p.done": 1,
  "p.total": 1,
}, "engine", "counts");
x("archive-gate.mjs", "archiveGate", {
  "invalid": 1,
  "cerr": 1,
  "gate2Failure.detail": 1,
  "refusal": 4,
  "lines[0]": 4,
  "lines[1]": 1,
  "handoffFailure.detail": 1,
  "named": 1,
  "remedy": 1,
}, "passthrough", "dispositionError/correctionError messages (escaped), the escaped refusal prefix, asCode() remedy lines, escaped obligation details, the escaped story list and engine remedy prose");
x("archive-gate.mjs", "archiveGate", {
  "outcomeOf(epic)": 1,
  "i.n": 1,
  "storiesOpen": 1,
  "tasksOpen": 1,
}, "engine", "outcomeOf() answers from KNOWN_OUTCOMES or `unknown`; a story number; each union part's open count (handoff-demand-blind-spots D2)");
x("archive-gate.mjs", "archiveGate", {
  "storyRemedy": 2,
  "taskRemedy": 1,
}, "passthrough", "the handoff's per-part remedy prose, composed in archiveGate() from an asCode() remedy line, engine flag text and the LIFECYCLE_MARKER constant");
x("argv-surface.mjs", "checkCommandLine", {
  "badFlag.name": 2,
  "verb": 1,
}, "engine", "the dispatched verb (VERB_POSITIONALS has a row for it) and a DECLARED flag name");
x("argv-surface.mjs", "surplusMessage", {
  "verb": 2,
  "arity.max === 0 ? \"no positional arguments\" : arity.form": 1,
  "prev.name": 2,
}, "engine", "verb, registry arity form, and a declared flag's name (undeclared flags are refused first)");
x("argv-surface.mjs", "undeclaredFlagMessage", {
  "verb": 6,
  "f": 1,
  "pos.form": 1,
  "msg": 1,
}, "engine", "verb, registry flag list and positional form; the caller tokens are escaped");
x("changelog.mjs", "changelog", {
  "secs.map(s => s.body).join(\"\\n\\n\")": 1,
}, "engine", "sections of the plugin's own shipped CHANGELOG.md (design D0)");
x("claims.mjs", "claim", {
  "claimExpiry(readRepoClaim())": 1,
  "claimExpiry(epic.claim)": 1,
}, "engine", "claimExpiry() is an ISO string computed from a parsed date, or null");
// command-exit.mjs is the ONE exit path every refusal now goes through (0.47.0). Both of its
// interpolations are judged here rather than in the five module-local `die` helpers the sweep used
// to judge: those helpers are gone, and what replaced them is this pair.
x("command-exit.mjs", "conductorDie", {
  "msg": 1,
}, "passthrough", "callers pass a literal or an already-escaped refusal, and command-exit.mjs writes it verbatim — the `conductor: ` prefix is the caller's, which is why it is not prefixed here");
// The four modules that phrase their refusals as FRAGMENTS and add the `conductor: ` prefix in a
// one-line local spelling (`refuse`, in each module — see its definition). The judgments named
// `die` before 0.47.0's sweep: the wrapper took that name, the shared exit path now does, and the
// two cannot share it without the shared one shadowing the local one at every converted call site.
x("claims.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "every caller escapes the values it quotes");
x("detour-stack.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "every caller escapes the values it quotes");
x("purge-logs.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "every caller passes a literal or a vocabulary list");
x("releases.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "every caller escapes the values it quotes");
x("command-exit.mjs", "refusalSummary", {
  "code": 1,
}, "not-output", "the CommandExit Error message; never printed, because die() has already written the refusal to the invocation's stderr");
x("claims.mjs", "refuseHeld", {
  "claimExpiry(claim)": 1,
}, "engine", "a computed ISO string");
x("claims.mjs", "refuseHeld", {
  "what": 1,
  "verb": 1,
}, "passthrough", "callers pass literal verbs and `this repository` or an escaped epic id");
x("claims.mjs", "writeRepoClaim", {
  "JSON.stringify(claim, null, 2)": 1,
}, "not-output", "the claim record's file BODY — the temp-file name it used to build (and interpolate) moved into the store's writeAtomic operation, so this declaration now holds only the body");
x("commit-watch.mjs", "beginObservation", {
  "target": 1,
  "process.pid": 1,
  "JSON.stringify({ anchor: nextAnchor || record.anchor, reported: merged })": 1,
}, "not-output", "the observation file body and its temporary name");
x("commit-watch.mjs", "observeLockPaths", {
  "commitObservePath(root)": 1,
}, "not-output", "a lock path");
x("constants.mjs", "asCode", {
  "remedy": 1,
}, "passthrough", "a builder result whose own values were swept where it was built");
x("constants.mjs", "escapeControls", {
  "c.charCodeAt(0).toString(16).padStart(4, \"0\")": 1,
}, "engine", "the escaper's own hex digits");
x("constants.mjs", "noRemedyMessage", {
  "kind": 1,
}, "engine", "kind is the literal epic|release");
x("constants.mjs", "printedId", {
  "kind": 1,
}, "engine", "kind is the literal epic|release");
x("constants.mjs", "unstorableSkipLine", {
  "kind": 1,
  "EPIC_ID_FORMAT.source": 1,
}, "engine", "kind is a literal (change|plan|archive directory); the id format is the engine's own regex source");
x("constants.mjs", "unstorableSkipLine", {
  "remedy": 1,
}, "passthrough", "sync's plan-rung remedy: an orNoRemedy() result built in sync, whose id goes through printedId and whose path through commandValue");
x("constants.mjs", "shellQuote", {
  "String(token).replace(/'/g, \"'\\\\''\")": 1,
}, "justified", "the quoter itself; every printing caller is judged at its own site");
x("constants.mjs", "warnDetachedTree", {
  "tag": 1,
  "writes || \"state\"": 1,
}, "engine", "a git tag name (git refuses control characters in ref names) and a literal");
x("created-at.mjs", "idNeedle", {
  "epicId": 1,
}, "not-output", "a git -S search needle");
x("created-at.mjs", "recoverCreatedAt", {
  "recovered": 1,
  "unrecoverable": 1,
  "missing": 1,
  "summary": 1,
}, "engine", "counts");
x("cross-spec-review.mjs", "releaseSpecFiles", {
  "r.id": 1,
  "path.relative(r.root, abs).split(path.sep).join(\"/\")": 1,
}, "not-output", "a Map key; record-cross-spec-review prints only the spec COUNT");
x("detour-stack.mjs", "pushDetour", {
  "pushReport": 1,
  "note": 1,
}, "passthrough", "the escaped save report, and deferralNote() which escapes the detour ids (Gate 2 T-I5)");
x("detour-stack.mjs", "popDetour", {
  "[...new Set(targets.map(d => orNoRemedy(() => `\\`record-reconcile ${printedId(pausedEpic)} --detour ${printedId(d)} --verdict valid|invalidated\\``)))].join(\", \")": 1,
}, "escaped", "each id through escapeControls; each command through orNoRemedy/printedId");
x("detour-stack.mjs", "popDetour", {
  "detourId": 1,
}, "escaped", "appendHonchoMemory → honchoMemoryLine() escapes it (design D7)");
x("disposition.mjs", "storyDispositionError", {
  "state": 1,
}, "engine", "the only caller passes the literal `wont-do` past the vocabulary check");
x("gate-guard.mjs", "setGateGuard", {
  "val": 2,
  "out.join(\"\\n\")": 1,
}, "engine", "val is validated on|off; out holds engine lines and escaped ids");
x("gate-guard.mjs", "reconcileBlockMessage", {
  "shape": 1,
}, "engine", "a FIXED LABEL from the frozen WRITE_SHAPE_LABELS set — writeShape() returns a member of it or null, and gate-guard-write-paths.test.mjs asserts every non-null return is a member. The label is text the engine wrote: the message carries no target path and no matched fragment, which is why it needs neither escaping nor a length bound");
x("gate-guard.mjs", "trackerBlockMessage", {
  "shape": 1,
}, "engine", "the same FIXED LABEL, on the arm that keeps its inverse — see reconcileBlockMessage above");
x("git.mjs", "appendRetraction", {
  "line": 1,
}, "not-output", "the detour log's file BODY; the line itself is built by the statement above and its values are escaped there");
x("git.mjs", "appendMinimalRetraction", {
  "line": 1,
}, "not-output", "the detour log's file BODY, same shape as appendRetraction's; the target's timestamp is a log-written ISO string");
j("overhead.mjs", "overheadText", ALL, "sink-flow", "every line is pushed onto L and the text is returned through L.map(escapeControls)");
x("overhead.mjs", "tok", {
  "estimateTokens(bytes)": 1,
}, "engine", "a number computed from a byte count; no workspace text");
x("overhead.mjs", "readListings", {
  "f": 2,
  "d": 1,
}, "not-output", "builds paths from directory entries of the plugin's own commands/, skills/ and agents/ to read them; the result reaches output only as a listing id inside overheadText's escaped lines or jsonText");
x("overhead.mjs", "collectSurfaces", {
  "slug(sec.heading)": 1,
  "base": 1,
  "n": 1,
  "l.file": 1,
  "l.name": 1,
  "l.description": 1,
  "plain": 1,
  "boardsLine": 1,
}, "sink-flow", "surface ids and sizes: they reach output only through overheadText's L.map(escapeControls) join or jsonText(); `plain` is concatenated to measure its byte length and never printed; `boardsLine` (project-boards) is the brief's boards-line literal, concatenated with a newline only to measure its byte length");
x("overhead.mjs", "overhead", {
  "jsonText(report, null, 2)": 1,
}, "json", "one JSON document through jsonText()");
x("list.mjs", "list", {
  "jsonText({ count: rows.length, epics: rows }, null, 2)": 1,
}, "json", "one JSON document through jsonText()");
x("subcommands.mjs", "retractDetour", {
  "wanted": 2,
}, "escaped", "wanted = escapeControls(the --minimal description), computed where it is declared and printed twice");
x("git.mjs", "appendDetourLog", {
  "line": 1,
}, "not-output", "the detour log's file BODY, same shape as appendRetraction's");
x("git.mjs", "commitsNotReachedBy", {
  "head": 1,
  "[...list].sort().join(\" \")": 1,
}, "not-output", "a cache key of full object names");
x("git.mjs", "differsFromHead", {
  "p": 1,
}, "not-output", "a git argument");
x("git.mjs", "resolveCommits", {
  "v": 1,
}, "not-output", "a git argument — one line of the batch-check stdin payload, peeled to ^{commit}. It was SINK-FLOW inside the execFileSync `input` option until 4.2 moved the call to the injected gateway, which is why the judgment moves from the sink heuristic to here. A value reaching this point has already had whitespace and control characters filtered out above it, and the loop's own `unresolved` message escapes every value it names");
j("subcommands.mjs", "reportSyncDryRun", ALL, "sink-flow", "the `sync --dry-run` report: every line is pushed onto L and written through L.map(escapeControls); the ids it names are escapeControls()-ed again at interpolation, and the counts are numbers");
j("spec-sync.mjs", "specSyncDetail", ALL, "sink-flow", "an integrity finding's detail (handoff-demand-blind-spots D6): its only caller is the delivered-epic-spec-deltas-absent CHECKS entry, printed through formatIntegrity()'s L.map(escapeControls); header names are JSON-quoted and the root is shellQuote()d");
x("spec-sync.mjs", "compareSpecSync", {
  "u.side": 1,
  "u.name": 1,
}, "not-output", "a finding's `headers` DATA (an unpaired RENAMED side and name); every surface that prints it goes through a line sink (integrity's formatter, buildBrief's L)");
x("spec-sync.mjs", "specPath", {
  "cap": 1,
}, "passthrough", "a capability directory name read from the archive, composed into a relative path that is either a git stdin line (not output) or printed inside specSyncDetail's sink-flow text");
x("git.mjs", "indexFileContents", {
  "String(p).replace(/^\\.\\//, \"\")": 1,
  "n": 1,
}, "not-output", "git arguments — the `:./<path>` lines of the cat-file --batch stdin payload (handoff-demand-blind-spots D5); the paths are engine-built `openspec/specs/<cap>/spec.md` names and never printed");
x("git.mjs", "unresolvedCommitsMessage", {
  "flags": 1,
}, "engine", "flags is a literal flag list passed by each caller; the values are escaped");
x("help.mjs", "flagLine", {
  "spec.flag": 2,
  "spec.requires": 1,
  "sig.padEnd(width)": 1,
  "marks.join(\", \")": 1,
  "sig": 1,
}, "engine", "flag registry rows");
x("help.mjs", "verbHelp", {
  "command": 1,
  "pos.form": 1,
  "s.flag": 2,
  "s.requires": 1,
  "head": 3,
  "epicBatchKeys().join(\", \")": 1,
  "POSITIONAL_USAGE[command]": 2,
  "out.join(\"\\n\")": 1,
}, "engine", "flag and positional registries, POSITIONAL_USAGE, epicBatchKeys()");
j("lane-routing.mjs", "suggestLane", ALL, "json", "one JSON document");
j("board.mjs", "board", ALL, "json", "one JSON document (jsonText) or boardText()'s three lines, each value through escapeControls");
j("rules.mjs", "missionSectionText", ALL, "sink-flow", "the `## Mission` section: its only consumer is rulesBlock()'s lines (split on \\n and joined through lines.map(escapeControls)); the statement and milestone are escapeControls'd before truncation");
j("mission.mjs", "lineError", ALL, "sink-flow", "a refusal fragment returned to applyMission(), whose caller mission() prints it only through die(`conductor: ${escapeControls(r.message)}`); the interpolated values are the flag name and a number, never stored text");
j("mission.mjs", "applyMission", ALL, "sink-flow", "every message it returns is printed only through mission()'s escapeControls (the refusal through die(), each note through errStream().write(escapeControls(n))); stored text (a release id, a criterion id) is escaped where it is interpolated");
j("mission.mjs", "missionShowLines", ALL, "sink-flow", "`mission show`'s lines, written only through mission()'s `.map(escapeControls).join(\"\\n\")`");
j("mission-record.mjs", "missionBriefLine", ALL, "sink-flow", "the brief's one mission line, pushed onto buildBriefParts's L and escaped where `plain` and `parts` are assembled; the statement and milestone are escapeControls'd before truncation");
j("triage.mjs", "triage", ALL, "json", "one JSON document");
j("unconsidered.mjs", "unconsideredOutcomesReport", ALL, "json", "one JSON document");
j("worktree-hygiene.mjs", "changesets", ALL, "json", "one JSON document");
j("worktree-hygiene.mjs", "verifyWorktrees", ALL, "json", "one JSON document; the branch-derived epic id is a JSON string");
x("lessons.mjs", "adviceText", {
  "body": 1,
}, "escaped", "body is built from escapeControls(rule) and escapeControls(file)");
x("lessons.mjs", "checkDetect", {
  "e.message": 2,
  "typeName(d)": 1,
  "unknown.map(k => JSON.stringify(k)).join(\", \")": 1,
  "k": 5,
  "d[k] === \"\" ? \"an empty string\" : typeName(d[k])": 1,
  "JSON.stringify(d.tool)": 1,
  "d.tool": 2,
  "code": 1,
  "JSON.stringify(nested)": 1,
  "cp.toString(16).toUpperCase().padStart(4, \"0\")": 1,
}, "not-output", "a rejected detect's `reason` is returned as DATA by checkDetect()/classifyLessons() and printed by nothing in the engine — the lesson-advice hook never reports a reject, and the one reader is lessons-index.test.mjs. Several values are workspace-authored (a lesson's keys, tool, regex text, a parse error quoting it), so a surface that ever PRINTS a reason must pass it through escapeControls at that site, where this sweep will see the new interpolation");
x("lessons.mjs", "classifyLessons", {
  "e.code || e.message": 1,
}, "not-output", "an unreadable lesson's `reason`, returned as data by classifyLessons() and printed by nothing in the engine (see checkDetect)");
x("links.mjs", "ordinal", {
  "n": 2,
  "{ 1: \"st\", 2: \"nd\", 3: \"rd\" }[n % 10] || \"th\"": 1,
}, "engine", "a number and its suffix");
x("links.mjs", "unknownLinkTypeMessage", {
  "t.type": 1,
  "t.drives": 1,
  "LINK_TYPES_WRITTEN.map(t => t.type).join(\", \")": 1,
}, "engine", "the link-type registry (the caller values are escaped)");
x("purge-logs.mjs", "purgeLogs", {
  "kind": 1,
  "bytes": 1,
  "f.kind": 1,
}, "engine", "kind validated against PURGE_KINDS, a byte count, an engine log kind");
x("refusal.mjs", "refusalFor", {
  "err.message": 1,
  "message": 1,
}, "passthrough", "conflict messages hold revision numbers and engine lock paths; unreadableStateMessage() carries a reason escaped where readStateFile() builds it");
x("remove-epic.mjs", "epicSummaryTable", {
  "escapeControls(e.id).padEnd(24)": 1,
  "escapeControls(String(e.title)).slice(0, 50).padEnd(50)": 1,
}, "escaped", "escapeControls(...) then padding/slicing");
x("save-report.mjs", "reportSave", {
  "line": 1,
}, "passthrough", "each caller's changed/unchanged line is swept at the caller");
x("self-hosting.mjs", "delegateToCheckout", {
  "r.error.message": 1,
  "r.error ? r.error.message : \"the child never started\"": 1,
}, "engine", "spawn errors of the node binary, and a literal for the one unreachable arm (2.6: the child has always started whenever this text is reached — it is defensive, not a value from git); the target path is escaped");
// ── 0.48.0 task 1.2: the record's persistence MOVED from state.mjs into the store (lib/store.mjs).
// These judgments moved WITH the shape they describe, in the same commit — the rule the sweep
// exists to enforce about itself. A judgment left keyed on `state.mjs` reads STALE, which is the
// loud half; the quiet half would have been a judgment that silently stopped covering anything.
x("store.mjs", "ROOT_ARTIFACTS", {
  "expected": 1,
  "found": 1,
  "reason": 2,
  "verb": 1,
}, "engine", "the StateConflictError / StateUnreadableError / StatePersistError constructors: revision numbers, an engine verb name and an engine-composed reason. They are judged under this name, not under a class name, because the sweep's enclosing-declaration heuristic attributes a `class X { constructor() {} }` to the last top-level declaration above it");
x("store.mjs", "recordConflictOn", {
  "verb": 1,
  "expected": 1,
  "found": 1,
}, "engine", "an engine verb name and two revision numbers, in the conflict sidecar's own log line");
x("store.mjs", "describeHolder", {
  "info.kind": 1,
  "c.pid": 1,
}, "engine", "an integer pid and an engine holder kind (host and time are escaped)");
x("store.mjs", "lockRefusalMessage", {
  "shown": 4,
  "bShown": 2,
  "expected": 3,
  "stale": 3,
  "rm": 2,
  "describeHolder(lock.holder)": 1,
}, "engine", "revision numbers, stale seconds and the engine's own lock paths relative to the project directory");
x("store.mjs", "lockPaths", {
  "STATE_PATH": 2,
}, "not-output", "lock and break-lock FILE paths; lockRefusalMessage prints a lock path only relative to the root it was built from");
x("store.mjs", "persistFailure", {
  "expectedRevision": 1,
  "diskRevision === null || diskRevision === undefined ? \"unreadable\" : diskRevision": 1,
}, "engine", "revision numbers");
x("store.mjs", "shapeProblem", {
  "bad": 1,
}, "engine", "an array index");
x("store.mjs", "unreadableStateMessage", {
  "err.message": 1,
}, "passthrough", "StateUnreadableError message: an engine display path and a reason escaped where the strict read builds it");
x("store.mjs", "diskStore", {
  "STATE_PATH": 1,
  "process.pid": 2,
  "Date.now()": 2,
}, "not-output", "TWO temporary file names, neither ever printed: the one the state is written to and renamed from, and the one writeAtomic builds for an artifact (the second pair of pid/timestamp is that one)");
x("store.mjs", "diskStore", {
  "expected": 1,
}, "engine", "a revision number in the lock-taken-over refusal");
x("store.mjs", "diskStore", {
  "JSON.stringify(next, null, 2)": 1,
}, "not-output", "the state file body");
x("store.mjs", "diskStore", {
  "p": 1,
}, "not-output", "the artifact path writeAtomic derives its temp name from");
x("store.mjs", "memoryStore", {
  "ARTIFACT.RECORD": 1,
}, "engine", "the LOGICAL artifact name (never a path — a memory store has none), in the unreadable-record error");
x("store.mjs", "memoryStore", {
  "name": 1,
}, "not-output", "the artifact key of a rotated entry in the memory map");
x("store.mjs", "memoryStore", {
  "JSON.stringify(record, null, 2)": 1,
}, "not-output", "the record's file BODY, serialised on read so the memory store can answer for the artifact it owns (added by 4.1's first migration, which asserts on the record's bytes)");
x("subcommands.mjs", "appendHonchoMemory", {
  "line": 2,
}, "escaped", "honchoMemoryLine() escapes the epic id and reason (design D7). TWO occurrences since 0.48.0 task 1.4: the line is printed to stdout AND appended to the log through the store, where before the append came from a path the declaration did not mention");
x("subcommands.mjs", "snapshot", {
  "buildBrief(state)": 1,
}, "not-output", "the brief SNAPSHOT's file BODY (`.conductor/brief.txt`), written through the store since task 1.4; buildBrief's own lines are the sink the briefing judgments already cover");
x("subcommands.mjs", "changedFiles", {
  "p": 1,
}, "not-output", "a git path list");
x("subcommands.mjs", "looksLikeUnloggedMinimalDetour", {
  "activeEpicId": 1,
}, "not-output", "a substring test against a commit subject");
x("subcommands.mjs", "ownArtifacts", {
  "epic.id": 1,
}, "not-output", "an artifact path compared against changed files");
x("subcommands.mjs", "retractDetour", {
  "commits.join(\", \")": 1,
  "label": 3,
}, "engine", "detours.log row shas, filtered to hexadecimal by rowShasOverlap(), or git's short sha");
x("subcommands.mjs", "runNudge", {
  "more": 1,
}, "engine", "an integer: the count of unreported commits past the walk cap, from commit-watch.mjs's counter");
x("subcommands.mjs", "retractDetour", {
  "msg": 1,
}, "passthrough", "refuse(): every caller escapes the values it quotes");
x("tracker-refresh-writeback.mjs", "recordTrackerRefresh", {
  "verdict": 2,
}, "engine", "verdict validated against the refresh verdict vocabulary before");
x("update-epic.mjs", "missingGateWithdrawals", {
  "r.gate": 1,
}, "not-output", "a state key");
// task 1.4: recordConflict()'s log-line interpolation MOVED to store.mjs (recordConflictOn), which
// already carries its own judgment for it. What is left here is the delegation, and a delegation has
// no interpolations — the entry is REMOVED rather than left to read STALE.

// ── mixed declarations, per expression
x("migrations.mjs", "upgrade", {
  "running": 1,
  "newest": 1,
}, "engine", "plugin versions of the running and installed engine");
x("migrations.mjs", "upgrade", {
  "applied": 2,
  "state.pmVersion || \"unknown\"": 3,
  "rewritten.join(\" \")": 1,
}, "engine", "a count; pmVersion AFTER stampVersion() wrote the running engine's version; engine-known file names");
x("migrations.mjs", "upgrade", {
  "delta.map(s => s.body).join(\"\\n\\n\")": 1,
}, "engine", "sections of the shipped CHANGELOG.md");
x("migrations.mjs", "upgrade", {
  "l": 2,
}, "escaped", "openspecCurrencyLines() returns its lines escaped (Gate 2 T-S2); optInLines() (gh#210) builds its lines from OPT_INS registry literals and state values it passes through escapeControls");
x("rules.mjs", "GATE_PROCEDURE_ITEMS", {
  "OPENSPEC_OPS.apply.skill": 1,
}, "engine", "a string from the frozen map in openspec-ops.mjs (openspec-2-compat 3.2): the 2.x apply skill's name, engine text, never caller text");
x("subcommands.mjs", "attributionNudge", {
  "OPENSPEC_OPS.archive.skill": 1,
}, "engine", "a string from the frozen map in openspec-ops.mjs (openspec-2-compat 3.2): the 2.x archive skill's name, engine text, never caller text");
x("opt-ins.mjs", "optInLines", {
  "summary": 1,
  "o.missing": 1,
  "o.command": 1,
}, "engine", "OPT_INS registry literals, and describe() output whose every state-derived value (reviewMode, tracker.system) goes through escapeControls inside the registry row; the override count is a number");
x("migrations.mjs", "upgrade", {
  "boardsNote": 1,
}, "engine", "boardsAnnouncement()'s one line (project-boards): an engine literal and the BOARDS_RELEASE constant, built from no stored text; empty when upgrade does not cross that release");
x("migrations.mjs", "upgrade", {
  "u": 1,
}, "engine", "untrackInstruction()'s lines: built only from ENGINE_IGNORED constants and a count, never from ls-files output (brief-txt-tracked-in-fleet-repos)");
x("subcommands.mjs", "init", {
  "l": 1,
}, "engine", "untrackInstruction()'s lines: built only from ENGINE_IGNORED constants and a count, never from ls-files output (brief-txt-tracked-in-fleet-repos)");
x("subcommands.mjs", "untrackInstruction", {
  "e.replace(/\\/$/, \"\")": 1,
  "specs": 1,
}, "engine", "ENGINE_IGNORED entries (module constants) the index was found to track — trackedEngineIgnored() returns entries, never git's lines");
x("rank.mjs", "reorder", {
  "msg": 1,
}, "passthrough", "fail(): every caller escapes the values it quotes");
x("reconciler-writeback.mjs", "recordReconcile", {
  "why": 1,
  "owedPhrase": 1,
}, "passthrough", "refuse(): every caller escapes; owedPhrase is built from escaped ids");
x("releases.mjs", "epicReasonPair", {
  "flagName": 2,
}, "engine", "flagName is the literal unmember|undefer");
x("releases.mjs", "release", {
  "EPIC_ID_FORMAT.source": 1,
  "reasonFlags.join(\" and --\")": 1,
  "reasonFlags[0]": 1,
  "one.flag": 1,
  "others[0].flag": 1,
}, "engine", "the id-format source and literal flag names");
x("releases.mjs", "release", {
  "derr": 1,
}, "passthrough", "an epicReasonPair() refusal, escaped where built");
x("releases.mjs", "release", {
  "printedId(unmember.epic) && unmember.epic": 1,
  "printedId(undefer.epic) && undefer.epic": 1,
}, "escaped", "printedId() throws the no-remedy signal on a control character, so the raw id is reached only without one (Gate 2 T-S2)");
x("releases.mjs", "release", {
  "releaseLine(releaseSummaries(state, state.epics).find(s => s.id === id))": 1,
}, "escaped", "releaseLine() escapes the release id (Gate 2 T-I3); the rest are counts");
x("update-epic.mjs", "updateEpic", {
  "trackerKeyRefusal(hit, candidate)": 1,
}, "passthrough", "tracker-dedup.mjs's refusal: every value it quotes is escaped (or printedId'd) where it is built");
x("remove-epic.mjs", "removeEpic", {
  "epicSummaryTable([epic, ...descendants])": 1,
}, "escaped", "the summary table escapes each cell; each id through escapeControls (cite(), a whole call to escapeControls, is trusted as its alias since Gate 2 W-M2 stopped a \"; \" string ending its declaration)");
x("remove-epic.mjs", "removeEpic", {
  "[...new Set(owed.map(r => orNoRemedy(() => `\\`record-reconcile ${printedId(r.holder)} --detour ${printedId(r.epic)} --verdict valid|invalidated\\``)))].join(\", \")": 1,
}, "escaped", "each command through orNoRemedy/printedId");
x("remove-epic.mjs", "removeEpic", {
  "dropTargets.map(p => orNoRemedy(() => `\\`drop-detour ${printedId(p)} --reason \"<why>\"\\``)).join(\", \")": 1,
}, "escaped", "the frame arm's drop-detour remedy (Gate 2 I-I1): each command through orNoRemedy/printedId, over paused-epic ids already de-duplicated through a Set");
x("remove-epic.mjs", "removeEpic", {
  "dropLine": 1,
}, "passthrough", "a conditional `+` chain of literals and the escaped drop-detour command list, which is swept where it sits");
x("remove-epic.mjs", "removeEpic", {
  "flag": 1,
  "how": 1,
}, "engine", "a literal flag name and engine wording");
x("subcommands.mjs", "supersedeAmended", {
  "shortSha(entry.sha)": 1,
  "replaced": 1,
  "reason": 3,
  "label": 2,
  "commands.join(\", \")": 1,
}, "engine", "reflog object names and git short shas; the reason is `amended into <sha>`; commands through orNoRemedy/printedId; ids escaped");
x("subcommands.mjs", "attributionNudge", {
  "asCode(cmd(e))": 1,
  "asCode(cmd(epic))": 3,
}, "escaped", "cmd() is attributionNudge's local builder: orNoRemedy(() => a template of printedId(epic.id) and resolved commit names); asCode() only wraps it");
x("subcommands.mjs", "attributionNudge", {
  "s": 1,
  "exclusion": 4,
  "candidates.map(e => `- ${asCode(cmd(e))}` + (e.attributedCommits.length === 0 ? \" (attributes no commits yet)\" : \"\")).join(\"\\n\")": 1,
}, "engine", "full commit object names from the observation, engine exclusion prose, and commands through asCode/orNoRemedy/printedId");
x("subcommands.mjs", "attributionNudge", {
  "id": 4,
}, "escaped", "the single candidate's id after escapeControls(epic.id) (hook-friction-0-51): bound once as `const id`, so the sweep cannot see the escape at each use");
x("subcommands.mjs", "attributionNudge", {
  "shortSha(c.sha)": 2,
  "shown(bookkeeping)": 2,
  "trailer": 4,
  "heldNote": 2,
  "attributionHolders(state, c.sha).map(i => `\\`${escapeControls(i)}\\``).join(\", \")": 1,
  "held.map(c => `\\`${shortSha(c.sha)}\\` is already attributed to ${attributionHolders(state, c.sha).map(i => `\\`${escapeControls(i)}\\``).join(\", \")}`).join(\"; \")": 1,
}, "engine", "git short shas of reflog-observed commits, joined by shown(), and the notes composed from them and fixed prose (hook-friction-0-51); the holder ids of an already-attributed commit pass through escapeControls (gh#213)");
x("subcommands.mjs", "isAttributionBookkeeping", {
  "a[1]": 1,
  "a[2]": 1,
}, "not-output", "the two capture groups of the archived-change path, interpolated into a LOOKUP KEY for files.includes(); the function returns a boolean and prints nothing (hook-friction-0-51)");
x("subcommands.mjs", "runNudge", {
  "shortSha(c.sha)": 1,
  "named.join(\", \")": 1,
  "named[0]": 1,
  "r": 1,
  "shortSha(s)": 1,
  "dead.map(s => `\\`${shortSha(s)}\\``).join(\", \")": 1,
  "deadProvenance": 1,
  "deadSentence": 2,
  "detected": 3,
  "loggedRows.map(r => `\\`retract-detour ${r} --reason \"<why>\"\\``).join(\", \")": 1,
  "retractPointer": 2,
}, "engine", "git short shas, detours.log row shas written by the engine, and engine sentences built from them");
x("subcommands.mjs", "sync", {
  "claim.label": 1,
  "added": 2,
  "skipped": 1,
  "setAside": 1,
}, "engine", "a literal artifact label and counts");
x("archive-gate.mjs", "setAsideDetail", {
  "day": 1,
}, "engine", "the first ten characters of a createdAt that Date.parse accepted — a YYYY-MM-DD registration day (moved with the set-aside line out of sync, so sync and integrity render it once)");
x("subcommands.mjs", "sync", {
  "setAsideDetail(e)": 1,
}, "passthrough", "the set-aside line's tail, composed and swept where it is built (setAsideDetail: escaped epic id, an asCode() remedy, engine prose)");
x("update-epic.mjs", "updateEpic", {
  "undoneNote": 2,
}, "passthrough", "the \"--status was NOT kept\" clause, composed just above from escapeControls(status) and literal text");
x("update-epic.mjs", "updateEpic", {
  "storyNote": 1,
}, "passthrough", "the \"story n (1-indexed): title\" echo (gh#176), composed where the story is resolved from the integer-validated index and escapeControls(title)");
x("subcommands.mjs", "sync", {
  "skipNote": 2,
}, "passthrough", "the skip-count clause, composed two lines above from a count and literal text");
x("subcommands.mjs", "sync", {
  "backfilled.join(\", \")": 2,
}, "engine", "backfilled ids passed STORABLE_EPIC_ID (no control character) before registration");
x("subcommands.mjs", "honchoMemory", {
  "note": 1,
}, "escaped", "deferralNote() escapes the detour ids (Gate 2 T-I5)");
x("gate-review-writeback.mjs", "recordGateReview", {
  "missingEvidence.join(\" and \")": 2,
  "baseSha": 1,
  "headSha": 1,
  "gate": 4,
}, "engine", "literal flag names, full object names resolved by git (unresolved values are refused first) and a validated gate number");
x("tracker.mjs", "setTracker", {
  "flag": 1,
  "field": 1,
  "kept": 1,
}, "engine", "a literal flag or field name and a direction from KNOWN_TRACKER_DIRECTIONS");
x("tracker.mjs", "setTracker", {
  "line": 1,
}, "passthrough", "notices built with escapeControls");
x("update-epic.mjs", "echoedTokens", {
  "name": 3,
  "shellQuote(`--${name}=`)": 1,
  "value(`--${name}`, inline)": 1,
}, "engine", "flag names are DECLARED (argv-surface refuses others first); values are shell-quoted only when they hold no control character, else REENTER_PLACEHOLDER");
x("update-epic.mjs", "regressionRefusal", {
  "asCode(l)": 1,
}, "escaped", "l is one line of obligationRemedy()'s output (remedyLines), a remedy builder composed through printedId/orNoRemedy; asCode() only wraps it (quoted() is resolved by the sweep as escapeControls)");
x("update-epic.mjs", "regressionRefusal", {
  "i.n": 1,
  "named": 1,
  "status": 1,
  "[...new Set(reenter)].join(\", \")": 1,
  "invocation": 1,
  "findings": 1,
  "remedies": 1,
}, "engine", "a story number; the escaped findings list; a validated status; declared flag names; dispositionInvocation()'s engine command or no-remedy prose; asCode() remedy lines");
x("update-epic.mjs", "updateEpic", {
  "linkTypeVocabulary()": 1,
  "twice": 1,
  "g": 3,
  "declared.setOnly": 1,
  "r.flag": 1,
  "r.key": 1,
  "contradictory.join(\", --clear \")": 1,
  "contradictory.join(\", --\")": 1,
  "n": 5,
  "colons": 1,
  "k": 1,
  "gate": 1,
  "row.flag": 1,
  "row.clearNote": 1,
  "stillThere.join(\", \")": 1,
  "notLanded.join(\", gate \")": 1,
  "flag": 1,
  "REFERENCE_WHY[kind]": 1,
}, "engine", "registry vocabularies and flag rows, validated gate numbers, story indices and colon counts, declared flag names, and resolved full commit names; the reference refusal's `flag` is one of two literal flag names its two call sites pass, and REFERENCE_WHY is a literal table keyed by storedEpicIdError()'s three-value vocabulary");
x("update-epic.mjs", "updateEpic", {
  "perr": 1,
  "e.message": 2,
  "err": 1,
  "verdict.message": 1,
}, "passthrough", "parentError / parseLinkFlags / parseStoryFlags / storyDispositionError / archiveGate messages, each escaping what it quotes where it is built");
x("remove-epic.mjs", "removeEpic", {
  "(owed.length ? `  ${owed.length} reconcile obligation link(s): ${cite(owed)}. Removing it would leave the owed ` + \"verdict nothing to be recorded against. Answer it first — \" + [...new Set(owed.map(r => orNoRemedy(() => `\\`record-reconcile ${printedId(r.holder)} --detour ${printedId(r.epic)} --verdict valid|invalidated\\``)))].join(\", \") + \" — then remove.\\n\" : \"\")": 1,
}, "passthrough", "a conditional `+` chain whose non-literal operands (the escaped citation, the orNoRemedy command list) are each swept where they sit");

// ── Gate 2 W-I2: ALL_CAPS names are no longer literal by their spelling. Each below lost that trust because
// its declaration is not a literal (the resolver in output-interpolations.mjs reads it), and is judged here.
x("commit-watch.mjs", "observeLockPaths", {
  "LOCK": 1,
}, "not-output", "a lock file path (LOCK is commitObservePath(root) + \".lock\")");
x("purge-logs.mjs", "purgeLogs", {
  "L.join(\"\\n\")": 1,
}, "passthrough", "L is a local array of templates and literals only (its file names through escapeControls), each value swept where it is built");
x("purge-logs.mjs", "purgeLogs", {
  "ARTIFACT.ACTIVITY_PREFIX": 1,
  "f.name": 1,
}, "engine", "the LOGICAL artifact name the removal addresses (task 1.4 moved this verb's removals onto the store): a segment's own name under the activity prefix, never a path — the dry-run listing above still prints the real file, which is where naming the file is the point");
x("rules.mjs", "rulesBlockAmbiguousMessage", {
  "L.join(\"\\n\")": 1,
}, "passthrough", "L is a local array of templates and literals only (err.markers mapped to a template), each value swept where it is built");

// ── execution-profile-layered-settings (0.51.0): the profile verbs and their pure helpers
j("execution-profile.mjs", "profileLines", ALL, "sink-flow", "every line is a raw string returned to a printer that joins them through lines.map(escapeControls): `profile` (profile-verbs.mjs), `rules --epic` and the brief. The values are closed-list literals, layer names (`lane:<lane>` is escapeControls()d where the source label is built) and ignored stored values, which are exactly what the printer escapes");
x("execution-profile.mjs", "parseSetProfile", {
  "role": 1,
  "r": 1,
  "u.role": 1,
  "clash.replace(\":\", \" \")": 1,
}, "engine", "field names built from the closed lists KNOWN_JOB_ROLES and `review`/`verbosity`/`model` — each parsed and validated earlier in the same function, so none is user text");
x("execution-profile.mjs", "applyProfileOps", {
  "ops.review": 1,
  "ops.verbosity": 1,
  "role": 1,
  "pair.model": 1,
  "pair.effort": 1,
  "u.role": 2,
}, "engine", "values that parseSetProfile already checked against their closed lists; the phrase is escapeControls()d again where set-profile prints it");
x("execution-profile.mjs", "modelText", {
  "pair.model": 1,
  "pair.effort": 1,
}, "passthrough", "text returned into profileLines (a sink-flow judgment); a stored, unvalidated pair is escaped by the printer that joins those lines");
x("profile-verbs.mjs", "setProfile", {
  "parsed.message": 1,
  "where": 3,
  "notes": 2,
}, "escaped", "parsed.message is composed of escapeControls()d values and closed-list literals (execution-profile.mjs); `where` is a literal or names the lane through escapeControls; `notes` maps the already-unset field names through escapeControls");
x("profile-verbs.mjs", "profile", {
  "f.epic": 1,
  "f.lane": 1,
  "scope": 1,
}, "sink-flow", "the scope label is the first line of the output, joined through lines.map(escapeControls); f.epic was just found in state.epics and f.lane in KNOWN_LANES");
x("execution-profile.mjs", "parseEpicProfileFlags", {
  "r.message": 1,
  "v.message": 1,
  "p.message": 1,
}, "escaped", "the refusal text of checkReview/checkVerbosity/parseModelPair (this file): every offending value in it goes through escapeControls, the rest is a closed-list literal");
x("execution-profile.mjs", "profileDeltas", {
  "role": 1,
}, "engine", "a job role from KNOWN_JOB_ROLES, a constants.mjs literal");
x("add-epic.mjs", "addEpic", {
  "profileFlags.message": 1,
}, "escaped", "parseEpicProfileFlags' refusal text (execution-profile.mjs): offending values escapeControls()d, the rest closed-list literals");
x("add-many.mjs", "addMany", {
  "r.message": 1,
  "v.message": 1,
  "m.message": 1,
}, "escaped", "the refusal text of checkReview/checkVerbosity/normalizeBatchModel (execution-profile.mjs): offending values escapeControls()d, the rest closed-list literals");
x("update-epic.mjs", "updateEpic", {
  "profileFlags.message": 1,
  "r.message": 1,
  "role": 2,
}, "escaped", "parseEpicProfileFlags/checkRole refusal text (offending values escapeControls()d); `role` is the --clear-model value AFTER checkRole accepted it from KNOWN_JOB_ROLES");
x("execution-profile.mjs", "laneLayerPhrase", {
  "layer.review": 1,
  "layer.verbosity": 1,
  "role": 1,
  "modelText(layer.model[role])": 1,
}, "engine", "each value is emitted ONLY after its checkReview/checkVerbosity/checkModelEntry accepted it from a closed list (a stored invalid value is skipped), and the role is KNOWN_JOB_ROLES");
x("execution-profile.mjs", "laneOverrideLines", {
  "lane": 1,
  "phrase": 1,
}, "engine", "`lane` iterates KNOWN_LANES (a constants.mjs literal); `phrase` is laneLayerPhrase's validated closed-list text");
x("execution-profile.mjs", "briefProfileLines", {
  "r.source": 1,
  "view.review.value": 1,
  "src(view.review)": 1,
  "view.verbosity.value": 1,
  "src(view.verbosity)": 1,
  "role": 1,
  "modelText(r.value)": 1,
  "src(r)": 1,
}, "sink-flow", "the lines are pushed onto buildBrief's L, joined through L.map(escapeControls); every value is a resolved closed-list value and a layer label (`lane:<lane>` is escapeControls()d where the label is built)");
x("rules.mjs", "profileScopeLines", {
  "l": 2,
}, "engine", "lines from profileBlockLines()/laneOverrideLines(): resolved closed-list values and layer labels only, the `ignored:` notes (the one place a raw stored value appears) filtered out");
x("gate1-guard.mjs", "gate1ActivationRefusal", {
  "gap": 1,
  "head": 2,
}, "passthrough", "gate1ActivationGap()'s reason: a closed set of literal sentences, the one stored value in it (a verdict name) escapeControls()d where the reason is built; `head` is that reason inside one literal sentence");
x("gate1-guard.mjs", "gate1ActivationNotice", {
  "gap": 1,
}, "passthrough", "gate1ActivationGap()'s reason, as for gate1ActivationRefusal: literal sentences with the one stored value escaped where it is built");
x("update-epic.mjs", "updateEpic", {
  "refusal": 1,
}, "passthrough", "gate1ActivationRefusal()'s text: every id in it goes through escapeControls/printedId/asCode where it is built");
x("active-pointer.mjs", "setActive", {
  "refusal": 1,
}, "passthrough", "gate1ActivationRefusal()'s text: every id in it goes through escapeControls/printedId/asCode where it is built");
x("add-epic.mjs", "addEpic", {
  "gate1Refusal": 1,
}, "passthrough", "gate1ActivationRefusal()'s text: every id in it goes through escapeControls/printedId/asCode where it is built");


// ── rules-block-session-cost: session-cost.mjs (pure) and its two printing call sites
x("session-cost.mjs", "fitBrief", {
  "originalBytes": 2,
  "originalBytes - cap": 1,
  "cap": 2,
  "where": 2,
}, "engine", "byte counts (the brief's measured size, the BRIEF_BYTE_CAP constant or the caller's integer cap) and a module literal naming the PROJECT.md section that holds the full text");
x("session-cost.mjs", "fitBrief", {
  "prefix": 1,
}, "passthrough", "the runtime-support floor line, composed and escaped by supportFloorLine() where it is built");
x("session-cost.mjs", "trimLine", {
  "chars.slice(0, max - 1).join(\"\")": 1,
}, "passthrough", "a slice of a line that was escaped at buildBriefParts's return; trimming on code points cannot introduce a control character");
x("session-cost.mjs", "sessionCostLines", {
  "file": 2,
}, "engine", "the basename of the rules file the platform's own precedence chain resolves (CLAUDE.md, AGENTS.md, HERMES.md) — engine vocabulary; both call sites also join the lines through escapeControls");
x("session-cost.mjs", "sessionCostLines", {
  "block.bytes": 1,
  "block.tokens": 1,
  "brief.bytes": 3,
  "brief.originalBytes": 2,
  "estimateTokens(brief.bytes)": 3,
  "cap": 3,
}, "engine", "byte and token counts computed by session-cost.mjs");
x("session-cost.mjs", "sectionTableLines", {
  "String(s.bytes).padStart(7)": 1,
  "pct": 1,
  "measured.bytes": 1,
  "measured.tokens": 1,
}, "engine", "byte counts, a one-decimal percentage and a token estimate");
x("session-cost.mjs", "sectionTableLines", {
  "s.heading": 1,
}, "passthrough", "a heading line of the generated rules block, which rulesBlock() already joined through lines.map(escapeControls) (a tracker repo can appear in one)");
x("conductor.mjs", "runInvocation", {
  "sectionTableLines(measureRulesBlock(block)).join(\"\\n\")": 1,
}, "passthrough", "`rules --sections`: the table's headings come from the block rulesBlock() already swept, the rest are counts");
x("render.mjs", "renderVerb", {
  "sessionCostReport(state, resolvePlatform({}, state)).map(escapeControls).join(\"\\n\")": 1,
}, "escaped", "the two cost lines, each through escapeControls before the join");
// token-spend-tracking-per-epic: the rules-block section
j("rules.mjs", "spendTrackingLines", ALL, "sink-flow", "a rules-block line builder: its only consumer is rulesBlock()'s lines (the role and phase lists are engine vocabulary)");
// ── spend-budget-and-stuck-loop-guard: the three verbs and the pure core (generated from the sweep's own findings, then judged)
x("spend-command.mjs", "mainState", {
  "r.reason": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "refuse", {
  "msg": 1,
}, "passthrough", "each call site's message, which escapes any stored or typed value where it is built");
x("spend-guard-verbs.mjs", "parseSetSpendGuard", {
  "UNSET_NAMES.join(\"|\")": 2,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "parseSetSpendGuard", {
  "FLAG_OF[clash]": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "applyGuardOps", {
  "field": 2,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "applyGuardOps", {
  "value": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "setSpendGuard", {
  "parsed.message": 1,
}, "passthrough", "parseSetSpendGuard's message, which escapes the values it quotes (escapeControls) where it is built");
x("spend-guard-verbs.mjs", "setSpendGuard", {
  "already.join(\", \")": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "setSpendGuard", {
  "where": 3,
}, "passthrough", "`epic <id>` / `lane <lane>` / `project`, the id and lane escaped where `where` is built");
x("spend-guard-verbs.mjs", "setSpendGuard", {
  "notes": 2,
}, "passthrough", "a parenthesised list of validated guard field names");
x("spend-guard-verbs.mjs", "setSpendGuard", {
  "described.join(\", \")": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "evaluate", {
  "main.reason": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "evaluate", {
  "ingestInfo.busy ? INGEST_BUSY : ingestInfo.reason": 1,
}, "passthrough", "spend's own ingest summary reason text (ingestForReport): literal sentences, no stored value");
x("spend-guard-verbs.mjs", "withdrawnNotices", {
  "n": 2,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "limitText", {
  "s.limit": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "limitText", {
  "s.source": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "reportLines", {
  "r.ledger": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "overrideSpendGuard", {
  "accepted.join(\"|\")": 2,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "overrideSpendGuard", {
  "signal": 5,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "overrideSpendGuard", {
  "ev.tracking": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "overrideSpendGuard", {
  "sig.state": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "overrideSpendGuard", {
  "sig.count": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "overrideSpendGuard", {
  "sig.limit": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard-verbs.mjs", "spendGuard", {
  "jsonText(out, null, 2)": 1,
}, "json", "--json: the whole stdout is one JSON document");
x("spend-guard.mjs", "tallyVerdict", {
  "gate": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard.mjs", "escalationTarget", {
  "model": 1,
}, "engine", "numbers, validated vocabulary (registry flag names, the closed signal and field lists), engine reason words, and values validated before this line");
x("spend-guard.mjs", "stopBlock", {
  "t.from": 1,
}, "passthrough", "a model name from the profile resolver; the whole block leaves through lines.map(escapeControls)");
x("spend-guard-verbs.mjs", "withdrawnNotices", {
  "before.map((k) => k.replace(\"gate\", \"gate \")).join(\" and \")": 1,
}, "engine", "gate keys filtered by a gate-number pattern before they are named, so only the literal words gate1 and gate2 can print");
x("spend-guard.mjs", "stopBlock", {
  "t.source": 1,
}, "passthrough", "a resolver source layer name (epic, lane:<lane>, project, default); the whole block leaves through lines.map(escapeControls)");

// ── release-planning-taxonomy: the initiative verb, non-goals, the planning fields and the release plan lines
j("initiative.mjs", "applyInitiative", ALL, "sink-flow", "every refusal message and note leaves through initiative(): die(`conductor: ${escapeControls(r.message)}`) and errStream().write(escapeControls(n)); the ids and caller text in it are escaped where built or are registry vocabulary");
j("initiative.mjs", "initiativeShowLines", ALL, "sink-flow", "every line is pushed onto L (or mapped into `lines`) and initiative() prints them through shown.lines.map(escapeControls).join");
j("releases.mjs", "purposeLine", ALL, "sink-flow", "one line pushed onto releaseShow's `out`, printed through out.map(escapeControls).join");
j("releases.mjs", "purposeSuffix", ALL, "sink-flow", "a suffix on a line pushed onto releaseShow's `out`, printed through out.map(escapeControls).join");
j("releases.mjs", "splitLines", ALL, "sink-flow", "its lines are pushed onto releaseShow's `out`, printed through out.map(escapeControls).join; the counts and percentages are numbers the engine computed");
x("non-goals.mjs", "addNonGoals", { "n": 1 }, "engine", "the per-record counter, a positive integer the engine computed (`n1`, `n2`, ...)");
x("non-goals.mjs", "parseRemoval", {
  "flag": 3, "prefix": 1, "what": 1, "shape": 4, "need": 3, "noun": 1,
}, "engine", "the flag name, id prefix, noun and `why`/`evidence` word are literals passed by the five call sites (initiative, mission, release, update-epic); `shape` and `need` are built from them. No caller-supplied text is interpolated");
x("epic-planning.mjs", "planningError", { "where": 1, "flag": 1 }, "passthrough", "w(flag)'s prefix and flag name: `where` is the caller's escaped batch-entry label (or empty), `flag` a literal flag spelling; every refusal returned from planningError() is wrapped in escapeControls where built, and lineFieldError escapes its own");
x("mission.mjs", "mission", {
  "missionSectionText(state)": 2, "missionNonGoalsSectionText(state)": 2,
}, "not-output", "string concatenation of two rules-block section texts to compare them before and after a write; never printed");
j("rules.mjs", "missionNonGoalsSectionText", ALL, "sink-flow", "the `## Mission non-goals` section: its only consumer is rulesBlock()'s lines (split on \\n and joined through lines.map(escapeControls)); the joined non-goal text is escapeControls'd before truncation");
x("subcommands.mjs", "untiedOutlet", {
  "rid": 1, "s": 1, "create": 1, "asCode(attribute)": 1, "asCode(addEpic)": 1, "asCode(member)": 1,
}, "engine", "rid is a release id that must make `maintenance-<rid>` pass STORABLE_EPIC_ID (a safe id) before anything is built; s is a full sha read from a reflog line; `create` and `attribute` are built through orNoRemedy()/printedId(), which print the no-remedy text for an id holding a control character");
x("subcommands.mjs", "attributionNudge", { "untiedOutlet(state, epic, list, cmd)": 1 }, "passthrough", "untiedOutlet()'s text, composed and escaped where it was built (see its judgment)");

// ── gh#262: the OpenSpec addenda check
j("openspec-addenda.mjs", "readGeneratedFiles", ALL, "sink-flow", "the directory-entry names it joins into repo-relative paths reach only openspecAddendaFindingLines, whose every line is returned through L.map(escapeControls); file CONTENT is never interpolated");

// ── pm-paths.mjs (openspec-2-compat 2.2): the one module that spells the record directory's name
x("pm-paths.mjs", "repoRel", {
  "LAYOUT.current": 1,
  "name": 1,
}, "engine", "repoRel builds a repository-relative record path: the frozen layout's directory name and the name argument, which every call site passes as a string literal naming an engine artifact (state.json, activity/, spend/...); it reads no stored text and no user input");
