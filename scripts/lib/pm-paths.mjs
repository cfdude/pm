// scripts/lib/pm-paths.mjs
// openspec-2-compat 2.2 (pm-paths-resolver). THE ONE MODULE THAT SPELLS THE RECORD DIRECTORY'S NAME.
//
// A LEAF: it imports Node built-ins and nothing from the engine, so any module may import it without a cycle (the sweeps in
// scripts/test/sweeps/pm-paths.test.mjs hold every other engine file to never spelling the name itself).
//
// THE LAYOUT IS DATA, NOT A ROOT. `LAYOUT` names the directory the engine writes (`current`) and the ones it would still read
// (`legacy`, empty in 0.58.0: reading a legacy folder is a later release's operation, with its own inverse analysis). Nothing here
// captures an invocation root at load time (0.47.0): every function that needs a root takes it as an argument, so two roots in one
// process give two results, each rooted at its own argument. `repoRel` takes none, because it names a path RELATIVE to the repository
// root: the spelling a refusal, a pathspec, an ignore line or a rules-text line prints.
//
// THE DEFAULTS ARE BYTE-FOR-BYTE THE PRE-REFACTOR ONES: `recordDir(root)` is `path.join(root, ".conductor")`, `repoRel("state.json")` is
// `.conductor/state.json` (always a forward slash: it is text and a git pathspec, never an OS path), and `recordPathRegex()`'s source
// is the literal the gate-guard carried.

import fs from "node:fs";
import path from "node:path";

/** The record directory's layout. Frozen; `legacy` is empty on purpose. */
export const LAYOUT = Object.freeze({ current: ".conductor", legacy: Object.freeze([]) });

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** The directory's name, as a bare segment: `.conductor`. */
export const recordDirName = () => LAYOUT.current;

/** The record directory under `root`, as an OS path. */
export const recordDir = (root) => path.join(root, LAYOUT.current);

/** One file (or directory) of the record, as an OS path under `root`. */
export const recordFile = (root, name) => path.join(recordDir(root), name);

/** A record path RELATIVE to the repository root, as text: `repoRel("state.json")` is `.conductor/state.json`,
 *  `repoRel("activity/")` keeps its trailing slash, `repoRel("commit-observe.json*")` keeps its glob, and `repoRel()` is the bare
 *  directory with its trailing slash (`.conductor/`). Built by concatenation, never `path.join`, so it is the same text on every OS
 *  and a trailing slash survives. */
export const repoRel = (name = "") => `${LAYOUT.current}/${name}`;

/** The gate-guard's "this argument names the record" pattern: the directory, or `state.json`, or a trailing-`*` glob of either, at any
 *  directory prefix. The dot of the directory name is escaped. Equal, source for source, to the literal it replaced. */
export const recordPathRegex = () => new RegExp(`(^|\\/)${escapeRegex(LAYOUT.current)}(\\*|\\/(state\\.json\\*?|\\*))?\\/?$`);

/** Every path a record file may be READ from, best first: the current one, then each legacy layout's. Writers use `recordFile`. */
export const readCandidates = (root, name) => [
  recordFile(root, name),
  ...LAYOUT.legacy.map((dir) => path.join(root, dir, name)),
];

/** Does `root` hold a record directory (current or legacy)? */
export const hasRecordDir = (root) => [LAYOUT.current, ...LAYOUT.legacy].some((dir) => fs.existsSync(path.join(root, dir)));
