# openspec-2-support Specification

## Purpose
TBD - created by archiving change openspec-2-compat. Update Purpose after archive.

## Requirements

### Requirement: Every OpenSpec operation pm names is the OpenSpec 2.x skill, from one map

`scripts/lib/openspec-ops.mjs` SHALL hold one frozen map from each operation (`propose`, `apply`, `archive`, `sync`, `update`,
`explore`) to `{ skill, invoke }`, and every engine emitter naming an operation SHALL interpolate from it, with no `/opsx:` literal
and no OpenSpec version branch. Shipped prose SHALL name the operation and its `openspec-*` skill, never `/opsx:`.

#### Scenario: The rules block names the 2.x skill

- **WHEN** the rules block is rendered for every supported platform
- **THEN** it names the `openspec-propose` skill where it names the propose operation, and contains no `/opsx:`

#### Scenario: The brief and the verbs emit the same name

- **WHEN** the session brief and the output of every verb that names an OpenSpec operation are captured
- **THEN** each name equals the map's entry for that operation and none contains `/opsx:`

#### Scenario: A shipped document that names a retired command fails the sweep

- **WHEN** a file under `commands/`, `skills/`, `agents/` or `README.md` contains any `/opsx:` slash command (pattern `/opsx:[a-z-]+`)
- **THEN** the sweep test fails, naming that file and line

#### Scenario: Historical text is allowlisted

- **WHEN** `CHANGELOG.md`, `docs/`, `openspec/specs/` or `openspec/changes/archive/` contains `/opsx:`
- **THEN** the sweep passes those lines

#### Scenario: The slash form lives only in the map

- **WHEN** `scripts/` (excluding `scripts/test/`, comments included) and shipped prose are scanned for the pattern `/opsx:[a-z-]+`
- **THEN** it appears in `scripts/` only in `scripts/lib/openspec-ops.mjs` (the sole allowlist entry), and in shipped prose not at all

### Requirement: pm states that OpenSpec 2.x is the only supported major

The README SHALL state that pm 0.58 and later support OpenSpec 2.x only (with the Node floor of the npm install as confirmed in task 0.2) and that pm
does not run `openspec update`, edit OpenSpec's files, or support stores. The engine SHALL emit one support line when the
installed major is below 2, and nothing when it is 2 or higher, absent, or undeterminable.

#### Scenario: Installed major 1

- **WHEN** the installed OpenSpec reports 1.17.0
- **THEN** exactly one support line is emitted, naming 1.17.0 and OpenSpec 2.x

#### Scenario: Installed major 2

- **WHEN** the installed OpenSpec reports 2.1.0
- **THEN** no support line is emitted

#### Scenario: Absent or unreadable is not a claim

- **WHEN** OpenSpec is not installed, or its version output cannot be parsed
- **THEN** no support line is emitted and nothing claims the install is current

#### Scenario: The README carries the statement

- **WHEN** `README.md` is read
- **THEN** it contains the 2.x-only statement, the Node floor that task 0.2 confirmed from the 2.1.0 package (22.20.0 if confirmed), and the unsupported stores sentence

### Requirement: The project-stamp drift check is retired

The engine SHALL NOT read `metadata.generatedBy` from, scan, or test git-tracking of `.claude/skills/openspec-*` or
`.claude/commands/opsx/`. `generatedByOf`, `projectOpenspecVersion`, `generatedArtifactsTracked`, `OPENSPEC_GENERATED_PATHS` and
the HOLD and diff text of the drift line SHALL NOT exist, and `commands/upgrade.md` SHALL NOT carry the drift-line step. The
global OpenSpec lockfile SHALL NOT be read.

#### Scenario: No project-stamp read remains

- **WHEN** `scripts/lib` is scanned for `generatedBy`, `.claude/skills/openspec` and `.claude/commands/opsx`, and `tool-currency.mjs` and `openspec-addenda.mjs` are scanned for the
  deleted skills-directory scan (a `readdirSync` of `.claude/skills` filtered by `isDirectory()` and the `openspec-` prefix)
- **THEN** none is found outside comments; the allowlist is the comment lines only (the `statSync(...).isDirectory()` that tests for the `openspec/` directory itself is a different call and is not in the scan)

#### Scenario: No openspec directory means no probe and no support line

- **WHEN** the brief or `upgrade` runs in a repo with no `openspec/` directory
- **THEN** `openspec --version` is not spawned and no support line is emitted, because the existence check precedes the version question

#### Scenario: A repo with symlinked skills is not misread

- **WHEN** the project holds `.claude/skills/openspec-*` as symlinks into `.agents/skills/`
- **THEN** `upgrade`, the brief and `status` emit no OpenSpec drift line and make no claim about those files

### Requirement: Addenda follow the 2.x text and the residual detector is gone

The addenda section SHALL be emitted whenever `openspec/` exists, with the onboard, verify and bulk-archive guardrail bullets
emitted unconditionally in skill-name, conditional wording; the archive clause SHALL cite no step number. The RESIDUAL detector
and `PM_OPENSPEC_ADDENDA` SHALL NOT exist; the MISSING check SHALL remain. The section SHALL stay within byte caps recomputed
for the new text.

#### Scenario: Emitted with no project skills present

- **WHEN** the block is rendered for a repo with `openspec/` and no `.claude/skills/openspec-*` at all
- **THEN** all three guardrail bullets are present

#### Scenario: Not emitted without OpenSpec

- **WHEN** the block is rendered for a repo with no `openspec/` directory
- **THEN** the addenda section is absent

#### Scenario: The clause carries no step number

- **WHEN** the section text is read
- **THEN** it contains the literal text `the archive skill's post-sync comparison` and does not contain `step 6` or any `step <digit>`

#### Scenario: Missing section is still reported

- **WHEN** a managed block lacks the addenda section in a repo with `openspec/`
- **THEN** the MISSING finding is reported, it carries no `openspec update --dry-run` line, and no finding is produced by reading any generated skill file

#### Scenario: Byte caps hold

- **WHEN** the section is rendered in full form
- **THEN** the section's size and each bullet's size are within the exported cap constants of `openspec-addenda.mjs` (the section cap and the per-bullet cap), and the test imports those constants and also pins their numeric values

### Requirement: Every engine spawn of openspec runs with telemetry and update checks off

`openspecSpawnEnv(baseEnv)` SHALL return a copy of `baseEnv` with `OPENSPEC_TELEMETRY=0`, `DO_NOT_TRACK=1` and
`OPENSPEC_NO_UPDATE_CHECK=1`, overriding any value the caller held. Every `execFileSync("openspec", ...)` call in `scripts/lib`
SHALL pass `env: openspecSpawnEnv(...)`. The engine SHALL spawn `openspec` at exactly two sites (validate and `--version`) and
SHALL NOT run `openspec version --check`, `update` or `init`.

#### Scenario: All three variables are set over any input

- **WHEN** `openspecSpawnEnv` is called with an env holding `OPENSPEC_TELEMETRY=1`, `DO_NOT_TRACK=0` and no update-check variable
- **THEN** the result carries `0`, `1` and `1` respectively, and the input object is unmodified

#### Scenario: The version probe uses it

- **WHEN** `installedOpenspec` falls back to spawning `openspec --version`
- **THEN** the spawn's env is the output of `openspecSpawnEnv`

#### Scenario: A spawn with a raw env fails the sweep

- **WHEN** a call to `execFileSync("openspec"` in `scripts/lib` passes `currentEnv()` or no `env`
- **THEN** the sweep test fails, naming that file and line

#### Scenario: Two spawn sites only

- **WHEN** `scripts/lib` is scanned for `execFileSync("openspec"`
- **THEN** exactly two sites are found, and no spawn passes `update`, `init` or `version --check`
