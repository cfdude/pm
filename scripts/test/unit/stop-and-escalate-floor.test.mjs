// scripts/test/unit/stop-and-escalate-floor.test.mjs
// stop-and-escalate-floor (failure-floor spec): gate-procedure item 9, an always-on stop at the second failure.
// Every assertion is over the RENDERED text or the registries; the floor is emitted text, not engine behaviour.

import assert from "node:assert/strict";
import { emptyRecord, memoryEngine, unitTest } from "../fixtures/unit-harness.mjs";
import { GATE_PROCEDURE_ITEMS, gateProcedureLines, rulesBlock } from "../../lib/rules.mjs";
import { KNOWN_PLATFORMS, VERB_FLAGS, EPIC_FLAGS } from "../../lib/constants.mjs";
import { OPT_INS } from "../../lib/opt-ins.mjs";
import { FULL_USAGE } from "../../lib/rules-usage.mjs";
import { profileContext } from "../../lib/execution-profile.mjs";

export const FLOOR_TITLE = "Stop and escalate at the second failure.";
/** The claims that must survive any rewording, on every surface (declared as the item's mustSay). */
export const FLOOR_CLAIMS = [
  "One retry is iteration",
  "the second failure of the same kind",
  "`certify` included",
  "the `review` role resolves to",
  "default `opus`",
  "the advisor tool",
  "At or above that tier: ask the user",
  "No switch or autonomy grant covers continuing",
  "`record-decision`",
  "floor override: <what/why/who>",
  "escalate once, to the stricter target (the user outranks a model tier)",
  "each stop that fired, or \"none\"",
];
const norm = (s) => s.replace(/[`*_]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

/** The rendered text of numbered item `n` inside `text`: its first line through the line before the next item or heading. */
export const itemBody = (text, n, title = FLOOR_TITLE) => {
  const lines = text.split("\n");
  const start = lines.findIndex(l => l.trim().startsWith(`${n}. **${title}**`));
  assert.ok(start !== -1, `no numbered item ${n}. **${title}** found`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex(l => /^\s*\d+\.\s+\*\*/.test(l) || /^## /.test(l) || l.trim() === "");
  return [lines[start], ...(end === -1 ? rest : rest.slice(0, end))].join("\n");
};
const floorIndex = () => GATE_PROCEDURE_ITEMS.findIndex(i => i.title === FLOOR_TITLE) + 1;
const floorText = (platform) => itemBody(gateProcedureLines(platform).join("\n"), floorIndex());

// ───────────── 1.1 item 9 exists on every platform, in every combination, with every claim ─────────────

unitTest("1.1 the floor is item 9, numbered after the existing eight", () => {
  assert.equal(floorIndex(), 9, `the floor must be the NINTH item, appended (tests and docs cite 1-8 by number)`);
  assert.equal(GATE_PROCEDURE_ITEMS.length, 9);
});

unitTest("1.1 the rendered item carries every declared claim, on every platform", () => {
  for (const platform of KNOWN_PLATFORMS) {
    const body = norm(floorText(platform));
    for (const claim of FLOOR_CLAIMS) {
      assert.ok(body.includes(norm(claim)), `the ${platform} item 9 is missing "${claim}"`);
    }
  }
});

unitTest("5.1 no platform's rendered item says \"Already at that tier\" (cfdude/pm#288: an actor ABOVE the review tier must not hand its evidence down)", () => {
  for (const platform of KNOWN_PLATFORMS) {
    const body = norm(floorText(platform));
    assert.ok(!body.includes(norm("Already at that tier")), `the ${platform} item 9 still says "Already at that tier"`);
    assert.ok(body.includes(norm("At or above that tier: ask the user")), `the ${platform} item 9 must say "At or above that tier: ask the user"`);
  }
  const item = GATE_PROCEDURE_ITEMS.find(i => i.title === FLOOR_TITLE);
  assert.ok(!item.mustSay.some(c => norm(c).includes("already at that tier")), "mustSay must not declare the old wording");
});

unitTest("1.1 the item declares every claim in mustSay, so a mirror cannot drop it", () => {
  const item = GATE_PROCEDURE_ITEMS.find(i => i.title === FLOOR_TITLE);
  assert.ok(item, "the floor item must exist before its claims can be checked");
  for (const claim of FLOOR_CLAIMS) {
    assert.ok(item.mustSay.some(c => norm(c) === norm(claim)), `mustSay must declare "${claim}"`);
  }
});

// ───────────── 1.3 size, and no hardcoded model ─────────────

unitTest("1.3 the rendered item (number and title included) is at most 750 bytes on every platform", () => {
  for (const platform of KNOWN_PLATFORMS) {
    const bytes = Buffer.byteLength(floorText(platform) + "\n", "utf8");
    assert.ok(bytes <= 750, `item 9 is ${bytes} bytes on ${platform}; the cap is 750 (~180 tokens)`);
  }
});

unitTest("1.3 the item names the review ROLE and hardcodes no model other than the stated default", () => {
  const body = floorText("claude-code");
  const models = body.match(/\b(opus|sonnet|haiku|fable|gpt[-\w.]*|gemini|claude-[\w.-]+)\b/gi) || [];
  assert.deepEqual([...new Set(models.map(m => m.toLowerCase()))], ["opus"], "only the built-in default is named");
});

// ───────────── 2.1 not switchable: the FULL block, every cell ─────────────

const profileWithReviewOverride = () =>
  profileContext({ ...emptyRecord(), reviewMode: "thorough", executionProfile: { model: { review: { model: "sonnet", effort: "low" } } } }, undefined);
const usages = [FULL_USAGE, { autonomy: false, releaseCandidate: false }];
const cells = function* () {
  const profiles = [null, profileWithReviewOverride()];
  for (const platform of KNOWN_PLATFORMS) for (const mode of ["off", "standard", "thorough"])
    for (const spend of [true, false]) for (const guard of [true, false])
      for (const usage of usages) for (const profile of profiles)
        yield { platform, mode, spend, guard, usage, profile };
};
const render = (c) => rulesBlock(null, c.mode, [], c.platform, c.profile, c.spend, c.guard, c.usage);

unitTest("2.1a the floor text is present in the full rules block in EVERY cell of the settings matrix", () => {
  let n = 0;
  for (const c of cells()) {
    n += 1;
    const body = norm(itemBody(render(c), 9));
    for (const claim of FLOOR_CLAIMS) {
      assert.ok(body.includes(norm(claim)), `${JSON.stringify({ ...c, profile: !!c.profile, usage: c.usage === FULL_USAGE ? "full" : "off" })}: item 9 is missing "${claim}"`);
    }
  }
  assert.ok(n >= 3 * 3 * 2 * 2 * 2 * 2, `the matrix must be walked in full, saw ${n} cells`);
});

unitTest("2.1a unsetting a configured spend limit leaves the item byte-identical", () => {
  for (const platform of KNOWN_PLATFORMS) {
    const on = rulesBlock(null, "standard", [], platform, null, true, true);
    const off = rulesBlock(null, "standard", [], platform, null, true, false);
    assert.match(on, /## Spend guard/, "the guard section exists while a limit is configured");
    assert.doesNotMatch(off, /## Spend guard/);
    assert.equal(itemBody(on, 9), itemBody(off, 9));
  }
});

unitTest("2.1b no flag in the registry and no OPT_INS id names a floor switch", () => {
  const SWITCH = /floor|escalat|second-failure/i;
  // `--escalated-to` is the pre-existing METER flag (`override-spend-guard`), where it records who a spend-guard STOP
  // went to; it matches /escalat/ by name and switches nothing. Exempted by command, so a flag of that name on any
  // OTHER verb still fails.
  const meterOnly = (f) => f.flag === "escalated-to" && (f.commands || []).length === 1 && f.commands[0] === "override-spend-guard";
  const names = [
    ...VERB_FLAGS.filter(f => !meterOnly(f)).map(f => f.flag), ...EPIC_FLAGS.map(f => f.flag), ...OPT_INS.map(o => o.id), ...OPT_INS.map(o => o.verb),
  ];
  assert.ok(names.length > 20, "the registries must actually be scanned");
  assert.deepEqual(names.filter(n => SWITCH.test(n)), []);
});

// ───────────── 2.3 the override and the joint STOP ─────────────

unitTest("2.3 the item names the override record for both tracking states, and one escalation on a joint STOP", () => {
  for (const platform of KNOWN_PLATFORMS) {
    const body = floorText(platform);
    assert.match(body, /`record-decision`/);
    assert.match(body, /update-epic <id> --notes "floor\s+override: <what\/why\/who>"/);
    assert.match(body, /while tracking is off/);
    assert.match(body, /`spend-guard` STOP too: escalate once, to the\s+stricter target/);
    assert.match(body, /No switch or autonomy grant\s+covers continuing/);
  }
});

// ───────────── 2.2 no migration: a 0.56.0-shaped record loads and nothing is written ─────────────

const v056 = () => ({
  version: 1, revision: 4, active: null, detourStack: [], pmVersion: "0.56.0",
  epics: [{ id: "a", title: "A", priority: "P1", status: "queued", role: "epic", lane: "superpowers", links: [], number: 1, attributedCommits: [] }],
});

unitTest("2.2 a 0.56.0-shaped record: read verbs succeed, the rules block carries the floor, and the load writes nothing", () => {
  const e = memoryEngine(v056());
  const before = JSON.stringify(e.store.record());
  assert.match(e(["list"]), /\ba\b/);
  assert.match(e(["rules"]), /\*\*Stop and escalate at the second failure\.\*\*/);
  assert.equal(JSON.stringify(e.store.record()), before, "no read verb wrote anything");
});
