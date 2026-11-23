## Why

Measured 2026-11-12: with `spendGuard` off, no always-on rule limits an implement or test fix loop. The only stop language
in the emitted rules is inside the `## Spend guard` section, which exists only while a limit is configured, and the guard
counts gate verdicts and tokens, not a test or certify failure repeating. A fix loop on a stubborn failure therefore runs
until a person notices. The owner's rule for all configuration: turning off a meter must never remove a floor.

## What Changes

- **A floor, always on.** The emitted gate procedure gains a ninth numbered required task item, "Stop and escalate at the
  second failure": after a second failed attempt at the same failure, stop same-tier retries, hand the evidence to the
  escalation target, and ask what is wrong and how to resolve it. The item is emitted on every platform, in every repo,
  whatever the spend settings, review mode or autonomy level.
- **Target.** The model the resolved `review` role names (`profile` prints it; built-in default `opus`), the advisor tool
  where the platform has one. An actor already at or above that tier escalates to the user.
- **Not switchable.** No flag, verb, `OPT_INS` row, profile value or autonomy grant removes or weakens the item. A person
  overriding it is noted, not switched: `record-decision` when spend tracking is on, `update-epic <id> --notes` when off.
  A floor and a spend-guard STOP together escalate once, to the stricter target.
- **The meter stays optional and separate.** `spend-guard`, `set-spend-guard`, `override-spend-guard` and the
  `## Spend guard` section are unchanged. The floor owns "stop after two", the meter owns counting and ceilings.
- **Mirrors.** The item reaches `skills/conductor/SKILL.md`, `commands/epic.md` and `commands/status.md`, each carrying the
  declared load-bearing claims; the README count and cost row are updated.
- No new verb, hook, state field or migration. The engine computes nothing for the floor: it is emitted text.

## Capabilities

### New Capabilities
- `failure-floor`: the always-on stop-and-escalate rule for repeated failure, its trigger, target, non-switchability, and its
  separation from the spend meter.

### Modified Capabilities
None. `spend-guard` and `gate-integrity` requirements are unchanged; the floor is ADDED beside them (design D6).

## Impact

- `scripts/lib/rules.mjs` (`GATE_PROCEDURE_ITEMS`, one item with its `mustSay` claims), the three mirrored docs, README
  count and cost row and "eight numbered" wording, this repo's managed `CLAUDE.md` block (regenerated, never hand-edited), the
  conductor skill, a changeset fragment, tests under `scripts/test/unit` and `assert`.
- Core per-session rules cost rises by about 180 tokens on every session (the `rules:the-gate-procedure` surface).
- Existing repos receive it through `/pm:upgrade`, which refreshes the rules block.

## Non-goals

- No hook. A hook cannot tell "the same failure" from a new one, and the gate-guard is the only sanctioned mechanical block.
- No counting verb, `failStreak` field or ledger read for the floor (design D2).
- No change to the spend guard's counting, limits, overrides or exit codes.
