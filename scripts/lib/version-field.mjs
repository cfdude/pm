// scripts/lib/version-field.mjs
// THE FROZEN STAMP READER (openspec-2-compat, history-fixtures). It answers ONE question about a state
// file's TEXT: what `pmVersion` does it carry. It has NO imports on purpose: a reader that imports the
// engine inherits every refusal the engine learns later (`loadState`, `shapeProblem`), and then a
// state.json written by pm 0.20 stops yielding its stamp the day a newer engine tightens its shape
// check, which is exactly when the migration gate needs the stamp most. Do not add an import here;
// the sweep in scripts/test/sweeps/ fails one.
//
// Contract: never throws. Reads only the top-level `pmVersion` string beginning with a semver triple
// (a suffix after the patch is ignored). Never reads `version`, which is the schema counter.
//   {kind:"ok", version}  the stamp
//   {kind:"absent"}       parsed JSON object with no usable stamp (callers treat it as 0.0.0)
//   {kind:"unreadable"}   not JSON, or JSON that is not an object

const SEMVER_TRIPLE = /^(\d+\.\d+\.\d+)/;

/** The stamp of a state file, from its text. */
export function readVersionField(text) {
  if (typeof text !== "string") return { kind: "unreadable" };
  let parsed;
  try { parsed = JSON.parse(text); } catch { return { kind: "unreadable" }; }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) return { kind: "unreadable" };
  const raw = parsed.pmVersion;
  const m = typeof raw === "string" ? SEMVER_TRIPLE.exec(raw) : null;
  return m ? { kind: "ok", version: m[1] } : { kind: "absent" };
}

/** Numeric semver compare: <0 if a<b, 0 if equal, >0 if a>b. Moved here unchanged from plugin-meta.mjs,
 *  which re-exports it. */
export function cmpVer(a, b) {
  const pa = String(a).split(".").map(n => parseInt(n, 10) || 0);
  const pb = String(b).split(".").map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}
