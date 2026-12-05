// scripts/lib/openspec-ops.mjs
// The ONE place pm names an OpenSpec operation (openspec-2-compat 3.1, design D2). No imports, no I/O, no version branch.
//
// OpenSpec 2.x ships its workflows as skills (`openspec-propose`, ...), not as `/opsx:*` slash commands, and pm supports 2.x only. Every
// engine emitter that names an operation interpolates `OPENSPEC_OPS[op].skill`, so prose names the SKILL and a change in how Claude Code
// invokes a skill is a one-line fix HERE. `invoke` is what a user or agent types to run it.
//
// WHAT TASK 0.2 CONFIRMED on a real OpenSpec 2.1.0 install (verification-2x.txt items 2 and 3): all six skill names (directories under
// `.agents/skills/`, symlinked from `.claude/skills/`), and the invoke form for PROPOSE ONLY (the init banner prints
// `/openspec-propose "your idea"`). The other five invoke forms follow the `/<skill-name>` convention but were NOT observed, so each is marked
// UNVERIFIED below: an emitter that needs an invocation to be right must use `propose`'s, or name the skill, never rely on an UNVERIFIED form.
//
// `onboard`, `verify` and `bulk-archive` are NOT here: they are not in the 2.1.0 default install, and the guardrail bullets that name them
// do so in conditional wording ("if the `openspec-onboard` skill is installed ...") in openspec-addenda.mjs.

const op = (skill, invoke) => Object.freeze({ skill, invoke });

/** operation -> { skill, invoke }. */
export const OPENSPEC_OPS = Object.freeze({
  propose: op("openspec-propose", "/openspec-propose"),                  // invoke CONFIRMED (2.1.0 init banner)
  apply: op("openspec-apply-change", "/openspec-apply-change"),          // invoke UNVERIFIED (0.2 did not observe it)
  archive: op("openspec-archive-change", "/openspec-archive-change"),    // invoke UNVERIFIED
  sync: op("openspec-sync-specs", "/openspec-sync-specs"),               // invoke UNVERIFIED
  update: op("openspec-update-change", "/openspec-update-change"),       // invoke UNVERIFIED
  explore: op("openspec-explore", "/openspec-explore"),                  // invoke UNVERIFIED
});

/** The operation names, in the order the map lists them. */
export const OPENSPEC_OP_NAMES = Object.freeze(Object.keys(OPENSPEC_OPS));
