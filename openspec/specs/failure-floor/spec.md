# failure-floor Specification

## Purpose
An always-on stop after a failure repeats: the agent stops same-tier retries and escalates. It is emitted text, independent of
the optional spend meter, and no setting removes it.

## Requirements

### Requirement: The floor is emitted as a numbered required gate-procedure item, unconditionally

The gate procedure pm emits SHALL carry a numbered required task item titled "Stop and escalate at the second failure",
on every platform and in every repo, whatever `spendGuard`, spend tracking, epic autonomy, review mode or execution profile
holds. The item SHALL have a tickable per-change form: at closeout the agent states each stop that fired, or "none".

#### Scenario: Emitted with every spend setting off

- **WHEN** the rules block is built for a repo with no spend guard limit, tracking off and no autonomy
- **THEN** the gate procedure contains the item, numbered after the existing items, and no `## Spend guard` section

#### Scenario: Emitted on every platform and in every combination

- **WHEN** the block is built for each platform with every combination of spend guard, tracking, autonomy and review mode
- **THEN** every output contains the item

#### Scenario: The closeout tick

- **WHEN** the item's text is read
- **THEN** it requires stating each stop that fired, or "none", at closeout

### Requirement: The trigger is the second failure of the same kind

The item SHALL direct the agent to stop at the second failed attempt at the same failure, where the same failure is the same
failing test, the same reviewer finding or the same error after a fix aimed at it, in any job role and from any signal
(test, lint, certify, hook refusal, review). A `maxFailedRounds` above 2 on the spend meter still applies to DIFFERENT
findings; the floor stops the same one.

#### Scenario: One failure is ordinary iteration

- **WHEN** the item's text is read
- **THEN** it permits one further attempt after the first failure and requires the stop at the second

#### Scenario: The trigger is not limited to gate reviews

- **WHEN** the item's text is read
- **THEN** it names `certify` failures and any role, which the spend meter does not count

### Requirement: The stop hands the evidence to a named target

The item SHALL require the agent to stop same-tier retries, hand the failing evidence (output, what was tried, the diff) to
the model of the resolved `review` role (named as the role, with `profile` as the lookup and `opus` as the built-in default),
through the platform's advisor tool where one exists, and ask what is wrong and how to resolve it. An actor already at or
above that tier SHALL escalate to the user. The emitted item text, its declared `mustSay` claim, the unit-test claim list and
every mirror SHALL phrase that clause as "At or above that tier: ask the user", so that no surface directs an actor above the
`review` tier to hand its evidence down to it.

#### Scenario: Target named by role

- **WHEN** the item's text is read
- **THEN** it names the `review` role and `profile`, and contains no hardcoded model other than the stated default

#### Scenario: No stronger tier available

- **WHEN** the failing actor already runs at or above the `review` model
- **THEN** the item directs the escalation to the user

#### Scenario: The emitted text says at or above

- **WHEN** the rendered item is read on every platform
- **THEN** it contains "At or above that tier: ask the user" and does not contain "Already at that tier"

#### Scenario: Every mirror carries the same claim

- **WHEN** `skills/conductor/SKILL.md`, `commands/epic.md`, `commands/status.md` and the managed `CLAUDE.md` block are read
- **THEN** each carries "At or above that tier: ask the user" and none contains "Already at that tier"

#### Scenario: The wording change stays inside the cap

- **WHEN** the rendered item is measured on every platform after the change
- **THEN** it is at most 750 bytes

### Requirement: Nothing switches the floor off

No flag, verb, `OPT_INS` row, profile field or autonomy grant SHALL remove, weaken or pre-authorize past the item, and epic
autonomy SHALL NOT bypass it. A person's decision to continue SHALL be noted: with `record-decision` while spend tracking is
on, with `update-epic <id> --notes "floor override: <what/why/who>"` while it is off.

#### Scenario: The full block carries the item in every cell

- **WHEN** `rulesBlock()` is rendered across reviewMode (off, standard, thorough), spend (on, off), guard (on, off), usage
  (full and all-off), profile (none and one overriding `review`) and every platform
- **THEN** the item-9 text is present in every output, so a switch of any name that omits it for some input fails the test

#### Scenario: No registry entry names a switch

- **WHEN** the flag registry and `OPT_INS` ids are scanned against `/floor|escalat|second-failure/i`
- **THEN** no entry matches
- **AND** `record-decision` refuses while tracking is off and has no who field, so who decided goes in `--what`, `--why` or the note

#### Scenario: Autonomy does not cover it

- **WHEN** an epic has `level: autonomous` with pre-authorizations
- **THEN** the emitted item still requires the stop, and says no switch or autonomy grant covers continuing

#### Scenario: An override with tracking on

- **WHEN** a person directs the agent to continue past the stop and spend tracking is on
- **THEN** the item directs the agent to record it with `record-decision`, with who decided in `--what` or `--why`

#### Scenario: Tracking off, person continues

- **WHEN** a person directs the agent to continue past the stop and spend tracking is off
- **THEN** the item directs the agent to note it with `update-epic <id> --notes "floor override: <what/why/who>"`, and
  `record-decision` is not required

### Requirement: The spend meter is separate and optional

The floor SHALL NOT depend on `set-spend-guard`, `spend-guard`, `override-spend-guard`, spend tracking or the `## Spend guard`
section, and configuring or removing them SHALL NOT change the item's presence or text.

#### Scenario: Removing the meter leaves the floor

- **WHEN** a configured spend limit is unset
- **THEN** the `## Spend guard` section disappears and the gate-procedure item is byte-identical

### Requirement: When the floor and the spend guard stop together there is one escalation, to the stricter target

When the floor fires and `spend-guard` also reports a STOP for the epic, the agent SHALL escalate ONCE, to the stricter of the
two targets, where the user outranks every model tier. The floor's override record (the requirement above) is owed for the
floor's stop, and `override-spend-guard` is still owed for the meter's own stop.

#### Scenario: Default profile, stuck review loop

- **WHEN** the profile is default (`review` resolves to `opus`), a review loop is stuck, the spend guard's rounds target is
  `fable` and the floor's target is the user (the failing reviewer is already at the `review` tier)
- **THEN** the agent escalates once, to the user, because the user is the stricter target
- **AND** a floor override record and an `override-spend-guard` record are both owed

### Requirement: The floor is instruction-only and bounded

The floor SHALL be emitted text: no engine verb, hook, state field or network call, and no `MIGRATIONS` entry. The rendered
item, number and title included, SHALL be at most 750 bytes on every platform. It SHALL be mirrored in the conductor skill,
`commands/epic.md` and `commands/status.md` through declared load-bearing claims (the README carries a count only).

#### Scenario: Size cap

- **WHEN** the rendered item is measured on every platform
- **THEN** it is at most 750 bytes

#### Scenario: A mirror that drops a claim fails

- **WHEN** a mirrored surface omits one of the item's declared claims
- **THEN** the mirror guard test fails naming the surface and the claim

#### Scenario: An old state file loads unchanged

- **WHEN** a state file written by 0.56.0 is loaded
- **THEN** it loads and nothing is rewritten
