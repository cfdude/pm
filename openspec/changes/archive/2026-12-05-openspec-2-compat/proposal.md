## Why

OpenSpec 2.0.0 and 2.1.0 deleted the `/opsx:*` slash commands, so pm's emitted rules, brief and about 31 shipped prose mentions
tell agents to run commands that do not exist (silent: the agent improvises). The generated-file assumptions behind pm's
drift check and addenda detectors (`.claude/skills/openspec-*` and `.claude/commands/opsx/*` as real, git-tracked files) are
false on 2.x, so the drift line can never fire again and the guardrail bullets stop being emitted in the default (global)
scope. Rob and the agent are the only users of pm, so pm moves to OpenSpec 2.x outright: no 1.x compatibility.

Two prerequisites for the releases after this one (0.59.0 `.conductor/` to `.pm/`, 0.60.0 global install) ride along because
neither can be tested without them: one module that owns every `.conductor/` path (158 hard-coded lines in 35 files under `scripts/lib` and `scripts/conductor.mjs`, verified with `rg -c`), and a
frozen version-field reader plus a fixtures-from-history harness (71 of 71 historical versions migrated in the prototype).
Issue cfdude/pm#288 adds one small wording fix to the always-on floor item, folded in because it touches the same
rules text.

## What Changes

- **OpenSpec 2.x only.** One module `scripts/lib/openspec-ops.mjs` maps each operation (propose, apply, archive, sync, update)
  to its 2.x skill name; engine emitters interpolate it. No version branching. Shipped prose, README, `commands/`, `skills/`
  and `agents/` name the operation and its `openspec-*` skill; a sweep pins zero `/opsx:` in shipped surfaces.
- **Drift check and addenda retired where 2.x makes them meaningless.** The project-stamp drift check and the RESIDUAL
  detector are deleted; the guardrail bullets are emitted unconditionally and reworded to skill names; the archive clause is
  re-anchored without a step number; one `openspecSupportLine()` warns when the installed CLI is below 2.
- **Spawn env.** `validateSpawnEnv` becomes `openspecSpawnEnv`, sets `OPENSPEC_TELEMETRY=0`, `DO_NOT_TRACK=1` and
  `OPENSPEC_NO_UPDATE_CHECK=1`, and is used at BOTH `openspec` spawn sites (the `--version` fallback used the raw env).
- **Path resolver.** `scripts/lib/pm-paths.mjs` becomes the only place `.conductor` is spelled in the engine. Pure refactor:
  every emitted byte and on-disk path is unchanged.
- **Frozen version reader and history harness.** `scripts/lib/version-field.mjs` (zero imports) reads the `pmVersion` stamp from
  state-file TEXT; four call sites migrate to it. `applyMigrations` is extracted from `upgrade`. 71 committed fixtures,
  goldens, an assertion-rung twin on every commit and a triggered functional run.
- **Floor wording (#288).** Item 9 (748 bytes today, 749 after, cap 750) reads "At or above that tier: ask the user" in the rules text, `mustSay`, the test claim and
  every mirror. The spec already says "at or above"; the emitted text did not.
- **BREAKING (documented, not enforced).** pm 0.58 supports OpenSpec 2.x only; pm no longer nudges `openspec update`, and
  ignores OpenSpec stores and a relocated `changes/` root.

## Capabilities

### New Capabilities
- `openspec-2-support`: emitters, addenda, support line and spawn env speak OpenSpec 2.x.
- `pm-paths-resolver`: one module owns every pm record path; the refactor is byte-identical.
- `history-fixtures`: frozen version-field reader, `applyMigrations`, and the fixtures-from-history harness.

### Modified Capabilities
- `failure-floor`: the target requirement's "already at" clause is restated as "at or above" with a scenario pinning the emitted text (#288).
- `emitted-instructions`: the location requirement names the archive operation by skill, not `/opsx:archive`.

## Impact

- Engine: `scripts/lib/{openspec-ops,pm-paths,version-field}.mjs` (new); `tool-currency.mjs`, `openspec-addenda.mjs`,
  `rules.mjs`, `briefing.mjs`, `subcommands.mjs`, `constants.mjs`, `store.mjs`, `migrations.mjs`, `plugin-meta.mjs`,
  `changelog.mjs`, `board.mjs`, `gate-guard.mjs` and the roughly 35 files that name `.conductor`.
- Shipped prose: about 31 `/opsx:` mentions across README, `commands/`, `skills/`, `agents/`; `docs/parity-ledger.json` only if a file is added there.
- Tests: new unit, assert, functional and sweep files; 35 test lines naming `/opsx:` updated; the 693 `.conductor` test literals stay (they are the contract until 0.59.0).
- Release 0.58.0: `plugin.json` version, changeset, README, Mintlify site (`mintlify-doc-sync`). Existing repos receive it through `/pm:upgrade`.

## Non-goals

- No `.pm/` folder, no `.conductor/` rename, no global install, no session-start maintenance (0.59.0 and 0.60.0).
- This repo's own tracked OpenSpec 1.x generated files (`.claude/commands/opsx/*`, `.claude/skills/openspec-*`) and the repo-local
  maintenance skills that name `/opsx:` (`.claude/skills/release-checklist/SKILL.md`, `.claude/skills/cross-spec-review/SKILL.md`)
  are left alone: they are not shipped to users, the first two are `openspec update` territory (pm never edits them), and the sweeps
  scan only shipped surfaces. They are refreshed by running `openspec update` with the 2.x CLI, which is the user's step.
- No 1.x compatibility, no version-branching resolver, no reading of OpenSpec's global lockfile, no OpenSpec store support.
- pm never edits files in OpenSpec-owned folders or `openspec/config.yaml`, and never runs `openspec init` or `openspec update`.
- Shipped prose that names `.conductor/` stays literal (static markdown); it is rewritten in 0.59.0.
- A scripted verb-sequence fixture generator is out; 0.58.0 ships init-only fixtures plus about 15 hand-built rich ones.
