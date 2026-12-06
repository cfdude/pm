## MODIFIED Requirements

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
