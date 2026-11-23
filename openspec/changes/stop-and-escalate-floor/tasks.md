# Tasks

## Commit mechanics

- **TDD.** Every behaviour task is RED then GREEN. Save the failing run as `red-<task>.txt` here and land it in ONE commit
  with its GREEN. RED notes are task-relative ("fails after 2.1"), never "fails today".
- **Rungs.** A value the engine produced is a UNIT test (`scripts/test/unit/`, `unitTest()`); bytes (rules text, docs,
  README) are FILE-rung (`scripts/test/assert/`). No functional work is expected; if `emitted-invocations` is touched, certify.
- **Certify.** Stage exactly, `node scripts/test/drift.mjs --phase pre-commit`, certify each bucket it names, commit plainly.
  Never `--no-verify`. Each commit: `git show --stat <sha>` and `update-epic stop-and-escalate-floor --attribute-commit <sha>`.
- **Changeset.** `.changesets/stop-and-escalate-floor.md`; `CHANGELOG.md` is consolidated at the cut.

## 0. Before any code

- [x] 0.1 **Re-read the source.** The epic has no `externalId`: read its notes in `.conductor/state.json`, this change, and
      `openspec/specs/spend-guard/spec.md` in full. Confirm `GATE_PROCEDURE_ITEMS` still has eight items.
- [x] 0.2 **Gate 1** (review `standard`) over proposal, design, `specs/failure-floor/spec.md` and this file; resolve design Q1
      to Q3 with the owner first. Fix Critical and Important, re-run `openspec validate stop-and-escalate-floor --strict`, then
      `record-gate-review stop-and-escalate-floor --gate 1 --verdict pass --artifact <path>… --reviewer "<identity>"`.
- [x] 0.3 **Release membership.** `release show 0.57.0` lists this epic.

## 1. The item and its claims (spec: failure-floor, requirements 1 to 4)

- [x] 1.1 RED (UNIT over `gateProcedureLines`): item 9 present on every platform and in every combination of spend guard,
      tracking, autonomy and review mode; text carries the declared claims (second failure, one further attempt allowed,
      any role and `certify`, the `review` role and `profile`, default `opus`, advisor, user when already at tier, no
      autonomy grant covers it, `record-decision` or `update-epic --notes` for an override, one escalation to the stricter
      target, closeout "none"). Use the item text drafted in design D7 (measured 723 bytes rendered, 748 after Gate 2 amendment; cap 750). Save `red-1.1.txt`.
- [x] 1.2 GREEN: add the item to `GATE_PROCEDURE_ITEMS` in `scripts/lib/rules.mjs` with `mustSay`. Changeset.
- [x] 1.3 RED then GREEN (UNIT): rendered item (number and title included) at most 750 bytes on every platform; no hardcoded model other than `opus`. RED:
      `red-1.3.txt` (fails after 1.1 with an over-long draft).

## 2. Not switchable and separate (spec: failure-floor, requirements 4 and 5)

- [x] 2.1 RED then GREEN (UNIT): (a) render the full `rulesBlock()` across reviewMode (off, standard, thorough) x spend x guard
      x usage (full, all-off) x profile (none, one overriding `review`) x every platform and assert the item-9 text is present in
      EVERY cell; unsetting a configured spend limit leaves the item byte-identical. (b) Separate assertion: no flag in the
      registry and no `OPT_INS` id matches `/floor|escalat|second-failure/i`. RED: `red-2.1.txt`.
- [x] 2.3 RED then GREEN (UNIT over the emitted text): the item names `record-decision` for tracking on and `update-epic <id> --notes
      "floor override: <what/why/who>"` for tracking off; it directs one escalation to the stricter target on a joint STOP.
      RED: `red-2.3.txt`.
- [x] 2.2 RED then GREEN (UNIT): a 0.56.0-shaped state loads and writes nothing; no `MIGRATIONS` entry added (the evidence
      for design D8).

## 3. Mirrors and measurement (spec: failure-floor, requirement 6)

- [x] 3.1 RED (FILE): find every mirror mechanically with `rg -n "Prove every guard can fail" commands skills`, and the claim
      guard's list at `scripts/test/assert/conductor-16.test.mjs:62,:252`: `skills/conductor/SKILL.md`, `commands/epic.md`,
      `commands/status.md` each carry every declared claim; the README gate-procedure paragraph says nine (a count only, not
      a claim mirror). Save `red-3.1.txt`.
- [x] 3.2 GREEN: write the three mirrors (`commands/status.md` near line 585); update the README "eight numbered" sentence. Re-run
      `node scripts/conductor.mjs overhead` and update the README `rules:the-gate-procedure` row and the surface cost test;
      record before and after bytes in the changeset. Refresh this repo's managed `CLAUDE.md` block with the `rules` verb,
      never by hand.
- [x] 3.3 `commands/spend-guard.md` "What it does not detect" gains one line: the floor covers repeated failures of any role.
      Claim no new file in `docs/parity-ledger.json` (no new command, skill or agent); state that in the commit.

## 4. Integration

- [x] 4.1 Run the whole assertion half once, then certify each bucket drift names. Report counts and unlisted flakes.

## R. Required task items (CLAUDE.md "The gate procedure", items 1 to 8, plus R.9 for item 9)

- [x] R.1 **Call-site completeness sweep** (item 1), derived mechanically and compared with design.md "Call sites":
      - `rg -n "GATE_PROCEDURE_ITEMS|gateProcedureLines" scripts`: every consumer sees nine items.
      - `rg -n "rulesBlock\(|writeRules\(" scripts/lib scripts/conductor.mjs`: every builder emits it with no new argument.
      - `rg -n -i "eight numbered|gate procedure of eight|items 1 to 8" README.md skills commands openspec/specs docs`: every count updated.
      - `rg -n "spendGuardLines|guardConfigured" scripts/lib`: the meter's emission untouched.
      - `rg -n "the-gate-procedure" scripts README.md`: cost row and surface map.
      State where the rule holds, justify each omission, and confirm design "Inverses" (none for the floor; the recorded
      override has `record-decision --withdraw`).
- [x] R.2 **Verify against the commit** (item 2): `git show --stat <sha>` per task; every claimed file is in THAT commit.
- [x] R.3 **Lifecycle marker** (item 3): `rg -n "pm:lifecycle" openspec/changes/stop-and-escalate-floor/tasks.md` lists R.6 and C.1 only.
- [x] R.4 **Attribute every commit** (item 4): `update-epic stop-and-escalate-floor --attribute-commit <sha>` in landing order;
      never the archive move or a lifecycle commit after Gate 2.
- [x] R.5 **Cross-spec review** (item 5): this change carries ONE spec file, so the two-spec threshold is not met. State that
      here when the release's other members are checked; if another 0.57.0 member adds a spec, run the `cross-spec-review`
      skill and `record-cross-spec-review 0.57.0 --verdict pass|fail --reviewer "<identity>"`.
- [ ] R.6 <!-- pm:lifecycle --> **Disposition** (item 6): satisfied by C.1.
- [x] R.7 **Route what the work taught you** (item 7), naming each as practice, tooling friction or process failure, with
      evidence. Candidate: register any follow-up for mechanical repeated-failure detection (a practice, only if the floor
      proves to be skipped), and `/pm:feedback` for any emitted instruction that did not run as written.
- [x] R.8 **Prove every guard can fail** (item 8, `mutation-pass` skill). Mutate and confirm a test fails: the item's
      presence on each platform, each declared claim, the 750-byte cap, the byte-identical-on-unset check, each mirror's
      claim check, and the registry scan: mutate `rulesBlock` in `scripts/lib/rules.mjs` with an input-conditional omission, e.g.
      replace `...gateProcedureLines(platform)` with `...(guard ? gateProcedureLines(platform) : [])`. No name is involved, so the
      `/floor|escalat|second-failure/i` check (b) cannot see it; assertion (a) must go red on it, and the run is saved. Also
      add a fake `OPT_INS` id `floorOff` and confirm (b) goes red. Save and commit as `openspec/changes/stop-and-escalate-floor/mutation-evidence.txt`.

- [x] R.9 **Floor closeout tick** (the item's per-change form, design D1): at closeout state each stop that fired (what failed
      twice, who it went to, the override record if any), or "none".

## G. Gate 2

- [x] G.1 **Gate 2** over `BASE..HEAD` (review `standard`): spec alignment, no network or git or dispatch in the engine, zero
      runtime dependencies, the spend guard untouched, mirrors in step. Record with `--base-sha`/`--head-sha` reaching every
      attributed commit.

## D. Docs (after Gate 2 only)

- [ ] D.1 README updated in 3.2; the Mintlify pass is carried to the 0.57.0 cut per the `mintlify-doc-sync` skill.

## V. Release discipline (0.57.0, at the cut)

- [x] V.1 Confirm `.changesets/stop-and-escalate-floor.md` covers every user-facing change.
- [ ] V.2 Bump `.claude-plugin/plugin.json` `version` at the cut, not in this change.

## C. Closeout

- [ ] C.1 <!-- pm:lifecycle --> Archive the change (`/opsx:archive`), then
      `update-epic stop-and-escalate-floor --status archived --outcome delivered --reason "<why>" --no-deferrals`.
