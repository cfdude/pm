# history-fixtures Specification

## Purpose
TBD - created by archiving change openspec-2-compat. Update Purpose after archive.

## Requirements

### Requirement: The version stamp is read by a frozen module that cannot refuse a file

`scripts/lib/version-field.mjs` SHALL have no imports. It SHALL take the TEXT of a state file and return `ok` with a version,
`absent` or `unreadable`, never throw, and never call `loadState` or `shapeProblem`. The stamp is the top-level `pmVersion`
string beginning with a semver triple; no other key is read. Callers treat `absent` as `0.0.0`. `cmpVer` SHALL move beside it,
unchanged.

#### Scenario: A well-formed stamp

- **WHEN** the text is `{"pmVersion":"0.40.0","version":1}`
- **THEN** the result is `{kind:"ok", version:"0.40.0"}`

#### Scenario: A suffix after the patch is ignored

- **WHEN** the stamp is `"0.56.0-rc.1"`
- **THEN** the version is `0.56.0`

#### Scenario: The 0.2.0 shape has no stamp

- **WHEN** the text is a 0.2.0 state file with no `pmVersion`
- **THEN** the result is `absent`, and the migration gate treats it as `0.0.0`

#### Scenario: A file the strict reader refuses

- **WHEN** the text is valid JSON that `shapeProblem` would refuse but carries a `pmVersion`
- **THEN** the reader returns the stamp

#### Scenario: Garbage never throws

- **WHEN** the text is empty, truncated JSON, a JSON array, or `null`
- **THEN** the result is `unreadable` or `absent` and no exception escapes

#### Scenario: The schema counter is not the stamp

- **WHEN** the text is `{"version":1}`
- **THEN** the result is `absent`

#### Scenario: Zero imports

- **WHEN** the module source is scanned
- **THEN** it contains no `import` or `require`

### Requirement: Every version-stamp reader uses the frozen module

The migration gate, the briefing, the changelog and the board SHALL obtain the stamp from `version-field.mjs`, not from
`state.pmVersion` after `loadState`. The writer `stampVersion` SHALL remain the only code that writes the stamp.

#### Scenario: A file the strict reader refuses still reports its stamp

- **WHEN** the frozen reader is given the text of a `state.json` that fails `shapeProblem` and carries `pmVersion: "0.30.0"` (unit rung, no repository)
- **THEN** it returns `{kind:"ok", version:"0.30.0"}`. This scenario claims nothing about `upgrade` on such a repo: `upgrade` calls `loadState()` (`migrations.mjs:228`) before it reads the
  stamp (`:234`), and `loadState` throws `StateUnreadableError` on a shape refusal (`state.mjs:92-97`, `store.mjs:717`), so a refused file stops `upgrade` before the stamp is read.

#### Scenario: Sweep over readers

- **WHEN** `scripts/lib` is scanned for `.pmVersion` reads
- **THEN** none is found outside `version-field.mjs`, the writer and the allowlist

### Requirement: Migrations run through one exported function

`applyMigrations(state, stamped)` SHALL be exported from `migrations.mjs` and SHALL be the loop `upgrade` calls, returning
`{ applied }`. A second application to its own output SHALL change nothing. No `MIGRATIONS` entry SHALL be removed or reordered.

#### Scenario: Idempotent

- **WHEN** `applyMigrations` is applied to a state, and then to its own result stamped at the current version
- **THEN** the second call returns `applied` empty and the state is equal

#### Scenario: Upgrade is behaviourally unchanged

- **WHEN** the existing upgrade and migration tests run after the extraction
- **THEN** all pass with no change to their expectations

### Requirement: One committed fixture per historical version, migrated to current

`scripts/test/fixtures/history/<version>/state.json` SHALL exist for each version derived from `plugin.json` history (71 at
authoring), plus about 15 hand-built rich fixtures. Goldens SHALL hold each migrated state at the current release with volatile
fields normalised. Each fixture SHALL migrate to the current `pmVersion`, pass `shapeProblem`, equal its golden, and be
unchanged by a second application.

#### Scenario: Each fixture reaches current

- **WHEN** every fixture's `state.json` runs through `applyMigrations` (assertion rung, no process, no git)
- **THEN** each result carries the current `pmVersion`, passes `shapeProblem` and equals its golden

#### Scenario: The reader's answer is pinned per fixture

- **WHEN** each fixture's text goes through the frozen reader
- **THEN** the answer equals the table of stamps for that version, with 0.2.0 as `absent`

#### Scenario: A changed golden byte fails

- **WHEN** one byte of one golden differs from the migrated result
- **THEN** the twin test fails naming the version

#### Scenario: Golden regeneration is explicit

- **WHEN** a release adds a migration
- **THEN** goldens change only through `generate.mjs --update-golden`, and the diff is the review

### Requirement: The real run is triggered and has an assertion twin of the same id

A functional test SHALL run the real `upgrade` twice and `verify-state` per fixture in a hermetic temp repository, excluded
from the default run and triggered by changes to `migrations.mjs`, `version-field.mjs`, `store.mjs` or `rules.mjs`. Its
assertion-rung twin of the same id SHALL run on every commit and add at most the budget task 1.6 enforces (set at 2 seconds, measured there with `/usr/bin/time -l`) to the default run.

#### Scenario: Drift script demands the twin

- **WHEN** the functional file exists and the assertion twin of its id does not
- **THEN** the drift script refuses

#### Scenario: Idempotent real upgrade

- **WHEN** the real `upgrade` runs a second time on a migrated fixture repo
- **THEN** `git status --porcelain` is empty

#### Scenario: Triggered by the subject

- **WHEN** `migrations.mjs` is staged
- **THEN** the pre-commit hook demands a recorded passing `certify functional` run over the staged index
