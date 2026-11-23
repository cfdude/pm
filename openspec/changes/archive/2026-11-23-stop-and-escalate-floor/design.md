## Context

See proposal.md, Why. Inputs: epic `stop-and-escalate-floor` notes (2026-11-12), the archived `spend-budget-and-stuck-loop-guard`
change, `scripts/lib/rules.mjs` (`GATE_PROCEDURE_ITEMS`, `gateProcedureLines`, `spendGuardLines` in `spend-guard.mjs`), and
`gate-integrity`'s requirement that gate-procedure items are numbered required task items with mirrored declared claims.
Constraints: zero-dependency engine, pm is an instruction layer (no network, no dispatch), no state schema change.

## Goals / Non-Goals

**Goals:** a stop that exists in every repo regardless of configuration; one definition of the trigger and target; a clear
split from the spend meter.
**Non-Goals:** mechanical detection of repeated failure; changing the meter.

## Decisions

**D1. The floor is gate-procedure item 9, not a conditional section.** A numbered required task item reached 14/14
adoption against 3/15 for prose (CLAUDE.md, gate procedure). It rides the existing `GATE_PROCEDURE_ITEMS` array, so every
platform builder, the `mustSay` self-check and the mirror guard already apply. Alternative rejected: a new `## Stop and
escalate` section, which would need its own surface id, mirror set and a place outside `CONDITIONAL_SECTIONS` to be
declared unconditional.
Precedent answered: `scripts/test/assert/conductor-34.test.mjs:154-160` keeps "delegate discovery" OUT of the list because
every item is a per-change record-correctness obligation ticked as a checkbox, and a per-action habit cannot be. The floor is
also a per-action habit, so it earns a gate item only through a tickable per-change form: at closeout the agent states each
stop that fired, or "none" (task R.9). The in-flight rule is the item's text; the tick is what makes it a gate obligation.

**D2. No engine counting.** "The same failure" is a judgment (same test id, same reviewer finding, same error after a fix
aimed at it), and a fix loop in implement or test roles produces no record the engine sees; `certify` runs are bound to the
index, not an epic. The item defines the trigger in words and relies on the agent; the spend meter keeps its recorded
counts. A new tally would be a second source of truth beside `gateRounds`.

**D3. Trigger: the second failure.** After one failed fix attempt, one more attempt is allowed (the second failure of the
same kind is the stop; the first is ordinary iteration). Counts any role (implement, test, review, mechanical) and any
signal (test, lint, certify, hook refusal, reviewer finding).

**D4. Target is the resolved `review` role's model.** The epic notes fix this default. The text names the role, not a
model, so it is static and tracks `set-profile` without the engine computing anything; `profile` is the lookup. An actor
already running at or above that tier (the escalation would not be a stronger model) escalates to the user. The advisor tool
is named as the first route where the platform provides one. This differs from the meter, which steps one rank above the
failing role's model (`escalationTarget`); the floor deliberately does not reuse it because it would need engine
computation and an actor model the engine cannot see.

**D5. Not switchable, enforced by a registry scan over the whole block.** `gateProcedureLines(platform)` takes only the
platform (`scripts/lib/rules.mjs:481`); a real switch would live in `rulesBlock()` (`rules.mjs:780`, item list spliced at
`:894`), which takes `reviewMode`, `spend`, `guard`, `usage`, `profile` and more. So assertion (a) renders the FULL
`rulesBlock()` output across the matrix reviewMode (off, standard, thorough) x spend (on, off) x guard (on, off) x usage
(`FULL_USAGE` and an all-off usage) x profile (null and a profile overriding `review`) x every platform, and asserts the
item-9 text is present in EVERY cell. Assertion (b), separate: no flag in the registry and no `OPT_INS` id matches
`/floor|escalat|second-failure/i`. (a) catches a switch whatever it is named; (b) catches a named one. The human override:
`record-decision` when spend tracking is on, else `update-epic <id> --notes "floor override: <what/why/who>"`. Verified:
`record-decision` refuses while tracking is off (`scripts/lib/decision-log.mjs:71-73`; default off, `spend-switch.mjs:12`) and
has no who field, so who decided goes in `--what`/`--why` or the note; it is NOT changed. No verb pre-authorizes continuing.

**D6. Separation from the meter, and one escalation when both stop.** The item lives in the core block; `spendGuardLines`
is unchanged and still emitted only while a limit is configured. When the floor and `spend-guard` both STOP, the agent
escalates ONCE, to the stricter target (the user outranks a model tier). Default profile, review=opus, stuck review loop: the
guard names `fable`, the floor names the user, the user wins. The floor's override record is owed for the floor's stop and
`override-spend-guard` for the meter's own. The `spend-guard` spec is not modified; all floor requirements live in
`failure-floor`.

**D7. Size and the draft text.** The item as drafted, rendered exactly as `gateProcedureLines` formats item 8 (number, bold
title, first line on the title's line, continuation lines indented three spaces):

```
9. **Stop and escalate at the second failure.** One retry is iteration; the second failure of the same kind (same test, finding or error, any role,
   `certify` included) is a STOP. Stop same-tier retries, hand the evidence (output, what was tried,
   diff) to the model the `review` role resolves to (`profile`; default `opus`; the advisor tool if
   present) and ask what is wrong. Already at that tier: ask the user. No switch or autonomy grant
   covers continuing; note a person's go-ahead (`record-decision`, or `update-epic <id> --notes "floor
   override: <what/why/who>"` while tracking is off). A `spend-guard` STOP too: escalate once, to the
   stricter target. At closeout state each stop that fired, or "none".
```

Measured 723 bytes rendered (node `Buffer.byteLength`, throwaway script, not committed). Cap: 750 bytes (measured, rounded
up to the next 50, below the 850 ceiling), held on every platform by a unit test. Cost: 723 / 4 = about 180 tokens, the one
figure used everywhere, confirmed by the `overhead` re-run in 3.2. The final wording may differ; the cap binds it.

**D8. Migration.** None: no state field. Existing repos get the text when `/pm:upgrade` rewrites the rules block; until then
their block lacks it, which the upgrade nudge already covers by version.

## Call sites

`GATE_PROCEDURE_ITEMS` consumers (`gateProcedureLines`, the `mustSay` self-check in tests), every builder of the rules block
(`writeRules`, the `rules` verb, `overhead.mjs`), the mirrors the claim guard reads (`skills/conductor/SKILL.md`, `commands/epic.md`, `commands/status.md`; `conductor-16.test.mjs:62,:252`), the README count and cost row (`README.md:393`, `:1870`, summary only), the README
"eight numbered" sentence, the declared-claims guard test, the overhead surface table. Derived mechanically in task R.1.

## Inverses

Floor: none, by design (a floor is never switchable). Recorded override: existing `record-decision --withdraw`. Item removal
is a code change, not an operation. Both stated and justified in R.1.

## Open Questions

- Q1. Target when the actor is already at the review tier: user (chosen) or the next rank up (meter behavior)?
- Q2. Is "second failure of the same kind" the right count, or should the first failure at a fresh tier get one extra try?
- Q3. Should the floor also be named in the SessionStart brief? Recommendation: no, the rules block is already loaded.
