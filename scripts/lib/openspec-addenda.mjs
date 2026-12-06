// scripts/lib/openspec-addenda.mjs
// Where pm's OWN clause for an OpenSpec workflow lives, and the read-only check that it lives there (gh#262; rewritten for 2.x by
// openspec-2-compat 3.4, design D4).
//
// THE FAILURE THIS ENDS. pm once hand-edited a line into OpenSpec's generated archive skill and command. `openspec update` rewrites those files
// (on 2.x it REPLACES the built-in `openspec-*` skill folders wholesale), so a clause kept only there has no durable home. pm carries its clause in
// the managed rules block (an "OpenSpec addenda" section, emitted whenever `openspec/` exists), which `openspec update` never touches, and the engine
// writes to NO OpenSpec-generated file and READS none: the RESIDUAL detector, which scanned those files for pm text, and its `PM_OPENSPEC_ADDENDA`
// registry are gone with that read.
//
// ARCHITECTURAL LAW, restated: pm is an INSTRUCTION layer. Nothing here spawns a process, runs `openspec`, or writes a file. The one check READS only
// the managed block. A source scan in scripts/test/assert/tool-currency.test.mjs fails the suite if a lib file passes the `openspec` binary an argv
// beyond the read-only pair it pins.
//
// ONE FINDING: MISSING — the repo uses OpenSpec but the managed block lacks the addenda section, so the clause has no surviving home.

import fs from "node:fs";
import { RULES_BEGIN_PREFIX, RULES_END, engineRoot, escapeControls } from "./constants.mjs";
import { rulesTarget } from "./platform.mjs";
import { hasOpenspecDir } from "./tool-currency.mjs";

/** The managed-block heading; the MISSING check and the section text agree on it by construction. */
export const OPENSPEC_ADDENDA_HEADING = "## OpenSpec addenda";

/** The id the MISSING line names: the pm clause that would have no surviving home. */
const CLAUSE_ID = "archive-sync-kept-allowance";

/** Byte cap for the whole section (heading, the `update` sentence, the archive clause and the three guardrail bullets). Measured at 798 bytes in task 3.4. */
export const OPENSPEC_ADDENDA_MAX_BYTES = 900;
/** Byte cap for each bullet. The longest (the bulk-archive disposition call) measures 257 bytes in task 3.4. */
export const OPENSPEC_ADDENDA_BULLET_MAX_BYTES = 300;

/** The guardrail bullets. `onboard`, `verify` and `bulk-archive` are NOT in OpenSpec 2.1.0's default install (design D2), so each is worded
 *  "If the `<skill>` skill is installed, ...": emitted for every repo with `openspec/`, true only where the skill exists. */
const GUARDRAILS = [
  "- If the `openspec-onboard` skill is installed, never run it: it archives with no gate or disposition.",
  "- If the `openspec-verify-change` skill is installed, it flags `<!-- pm:lifecycle -->` tasks as CRITICAL: a false positive (#261). Never tick or unmark one.",
  "- If the `openspec-bulk-archive-change` skill is installed, it records no dispositions: afterwards run `update-epic <id> --status archived --outcome <outcome> --reason \"<why>\"` per member, with a deferral assertion (`--no-deferrals` only if there are none).",
];

/** The section for the managed block, or "" when the repo does not use OpenSpec. PURE. The archive clause is anchored on the skill's post-sync
 *  comparison and names no step number: in OpenSpec 2.1.0 the comparison is step 4 and step 6 is only the summary, and a number goes stale. */
export function openspecAddendaSectionText({ hasOpenspec } = {}) {
  if (!hasOpenspec) return "";
  return [
    OPENSPEC_ADDENDA_HEADING,
    "",
    "`openspec update` replaces the built-in `openspec-*` skill folders wholesale and pm never edits them; keep any pm clause here, never there.",
    "- Archive: in the archive skill's post-sync comparison, a spec the sync deliberately kept and reported is also a match.",
    ...GUARDRAILS,
  ].join("\n");
}

/** The text between the managed-block markers, or "" when the file carries no complete block. */
function managedBlockBody(text) {
  const start = text.indexOf(RULES_BEGIN_PREFIX);
  if (start < 0) return "";
  const end = text.indexOf(RULES_END, start);
  return end < 0 ? "" : text.slice(start, end);
}

/** PURE findings over what was read: `{ missing: [{ id }] }`. */
export function openspecAddendaFindings({ hasOpenspec, blockText = null } = {}) {
  const out = { missing: [] };
  if (!hasOpenspec) return out;
  // `null` means no rules target exists yet: nothing to compare against, so say nothing.
  // Only the text BETWEEN the managed-block markers counts: the user's own "## OpenSpec addenda" heading outside the block is
  // not pm's section and must not hide a real MISSING. No markers at all is no block.
  if (blockText !== null && !managedBlockBody(blockText).includes(OPENSPEC_ADDENDA_HEADING)) out.missing.push({ id: CLAUSE_ID });
  return out;
}

/** The brief / upgrade lines for `findings`. Only the clause id is ever interpolated. Empty findings render nothing. */
export function openspecAddendaFindingLines(findings) {
  return findings.missing.map((m) =>
    escapeControls(`⚠ OpenSpec addenda MISSING — this repo uses OpenSpec but the managed block has no OpenSpec addenda section, ` +
      `so \`${m.id}\` has no surviving home. Run \`write-rules\` (or the upgrade) to refresh the block.`));
}

/** The lines `openspecAddendaFindingLines` renders for this repo, read from disk. READ ONLY: the one file read is the managed block. */
export function openspecAddendaLines(platform = "claude-code") {
  const root = engineRoot();
  if (!hasOpenspecDir(root)) return [];
  let blockText = null;
  try { blockText = fs.readFileSync(rulesTarget(platform, root), "utf8"); } catch { blockText = null; }
  return openspecAddendaFindingLines(openspecAddendaFindings({ hasOpenspec: true, blockText }));
}

/** The section text for this repo, as `rulesBlock`'s input: "" when `openspec/` is absent. */
export function currentOpenspecAddendaSection() {
  return openspecAddendaSectionText({ hasOpenspec: hasOpenspecDir(engineRoot()) });
}
