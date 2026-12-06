# pm-paths-resolver Specification

## Purpose
TBD - created by archiving change openspec-2-compat. Update Purpose after archive.

## Requirements

### Requirement: One module spells the record directory name

`scripts/lib/pm-paths.mjs` SHALL be the only engine module (`scripts/lib/*.mjs` and `scripts/conductor.mjs`) containing the literal `.conductor` outside a comment, a migration
entry or a historical fixture. It SHALL be a leaf module taking the root per call, exporting `recordDirName`, `recordDir`,
`recordFile`, `repoRel`, `recordPathRegex`, `readCandidates` and `hasRecordDir` over one frozen layout
`{ current: ".conductor", legacy: [] }`.

#### Scenario: Every function's output is pinned

- **WHEN** each exported function is called with a fixed root and name
- **THEN** its output equals the value pinned in the unit test, with `.conductor` as the directory

#### Scenario: A second spelling fails the sweep

- **WHEN** a `scripts/lib/*.mjs` file or `scripts/conductor.mjs` other than `pm-paths.mjs` contains `.conductor` outside a comment and outside the allowlist
- **THEN** the sweep fails, naming the file and line

#### Scenario: No path built from the literal remains

- **WHEN** the engine is scanned for `path.join(` calls that include a `".conductor"` argument
- **THEN** none is found outside `pm-paths.mjs`

#### Scenario: The root is per call

- **WHEN** the module is imported and then called with two different roots in one process
- **THEN** each result is rooted at its own argument

### Requirement: The resolver is a refactor and changes no emitted or written byte

Every file the engine writes SHALL keep its path and bytes, and every PATH-BEARING refusal, warning, brief line, ignore line, pathspec and
rules-text line (text that spells a record path) SHALL be byte-identical to the engine before the path refactor (goldens captured at task 2.1).
`constants.mjs` SHALL keep its six path exports as wrappers over `pm-paths.mjs`. Machine-local artifacts SHALL be listed in the `ARTIFACT_LOCAL` side table (`store.mjs`), with no effect.

#### Scenario: The byte-identity claim is scoped to the refactor

- **WHEN** groups 3 and 5 of this release reword non-path text (OpenSpec skill names, the addenda, the removed drift line, floor item 9)
- **THEN** the goldens are re-baselined after each group (tasks 3.7 and 5.5) with the diff reviewed, and no path-bearing line appears in either diff

#### Scenario: The rules block is byte-identical

- **WHEN** `rulesBlock()` is rendered for every platform and opt-in combination the existing rules fixtures cover, once the group-2 refactor is complete and before any group-3 or group-5 wording change
- **THEN** each output equals the output captured at task 2.1 byte for byte

#### Scenario: Upgrade on a current repo writes no diff

- **WHEN** `upgrade` runs twice on a repo already at the current version, with the real git gateway
- **THEN** the working tree is unchanged by both runs (this scenario holds at the end of group 2; after groups 3 and 5 it is re-checked against the re-baselined goldens)

#### Scenario: The gate-guard adversarial set still passes unchanged

- **WHEN** the existing gate-guard tests run against `recordPathRegex()`
- **THEN** every one passes with no edit to its expectations

#### Scenario: Wrapper importers are untouched

- **WHEN** the six `constants.mjs` names are imported by their existing callers
- **THEN** no caller's import line changed and each returns the pre-refactor value

#### Scenario: The local tag has no effect

- **WHEN** an artifact is listed in the `ARTIFACT_LOCAL` side table (`isLocalArtifact` answers true for it)
- **THEN** its path, its write and its git-ignore treatment are those it had before the change

### Requirement: Every record-path call site routes through the resolver

Each engine site that builds a filesystem path (kind A), a git pathspec, ignore line or regex (kind B), a message naming a record
path (kind C), a `verb-effects` writes description (kind D) or a rules-text line (kind E) SHALL obtain the path from `pm-paths.mjs`.
The set of sites SHALL be derived mechanically with `rg` for `.conductor` and recorded in the change, with each omission justified.

#### Scenario: Message text interpolates the resolver

- **WHEN** a refusal, warning or `verb-effects` description names `state.json`
- **THEN** the text is produced from `repoRel("state.json")` and equals the pre-refactor string

#### Scenario: Shipped markdown stays literal in this release

- **WHEN** `commands/`, `skills/`, `agents/` and README are scanned for `.conductor/`
- **THEN** the mentions are unchanged and are not part of the sweep's failure set
