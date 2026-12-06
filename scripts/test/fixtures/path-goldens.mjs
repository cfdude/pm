// scripts/test/fixtures/path-goldens.mjs
// openspec-2-compat 2.1 (pm-paths-resolver, "The resolver is a refactor and changes no emitted or written byte").
// CHARACTERIZATION CAPTURE. The goldens under scripts/test/fixtures/path-goldens/ were captured from the engine BEFORE any
// group-2 site moved to pm-paths.mjs, so they are what the engine said while it still spelled `.conductor` itself. They hold
// every PATH-BEARING byte the group-2 refactor must keep:
//   rules/<platform>--<case>.md  the rendered managed rules block, every platform and every opt-in shape the existing fixtures cover
//   values.json                  ENGINE_IGNORED, the six path wrappers at a fixed root, the display and report constants, every
//                                VERB_EFFECTS row, the bookkeeping predicates over a fixed list of candidate paths
//   messages.json                what the engine printed (stdout, stderr, exit status) running a fixed set of scenarios in-process,
//                                the temp root replaced by <root>: refusals, warnings, brief lines, init and render notices
//   gitignore.txt                the .gitignore `init` writes
// Groups 3 and 5 reword non-path text on purpose and RE-BASELINE these (tasks 3.7 and 5.5) with the diff reviewed: a
// path-bearing line must not appear in either re-baseline diff.
//
// REGENERATE:  node scripts/test/fixtures/path-goldens.mjs --update-golden
// The test (assert/path-goldens.test.mjs) reads the committed files and never regenerates its own expectation.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { invokeEngine, withAssertInvocation } from "./assert-harness.mjs";
import { tmpRepo } from "./helpers.mjs";

export const GOLDEN_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "path-goldens");
const lib = (name) => pathToFileURL(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "lib", name)).href;

/** Volatile tokens replaced so a golden does not move with the clock or the release bump. */
const normaliseText = (text, root) => text
  .split(root).join("<root>")
  .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z/g, "<timestamp>")
  .replace(/\d+ bytes \(~\d+ tokens\)/g, "<N> bytes (~<N> tokens)")
  .replace(/pm \d+\.\d+\.\d+/g, "pm <version>");

/** The rules-block cases: the same shapes the functional emitted-invocations test renders, plus the review modes. */
function rulesCases() {
  const gh = { system: "github-issues", repo: "o/n", direction: "inward" };
  const jira = { system: "jira", projectKey: "ABC", direction: "outward" };
  const ghSecondary = [{ system: "github-issues", repo: "o/s", role: "secondary" }];
  return [
    ["no-tracker", [null, "standard", []]],
    ["github-inward", [gh, "standard", []]],
    ["jira-outward", [jira, "standard", []]],
    ["github-with-secondary", [gh, "standard", ghSecondary]],
    ["review-off", [null, "off", []]],
    ["review-thorough", [null, "thorough", []]],
    ["spend-on", [null, "standard", [], null, true]],
    ["spend-guard-on", [null, "standard", [], null, false, true]],
    ["autonomy-off", [null, "standard", [], null, false, false, { autonomy: false, releaseCandidate: true }]],
    ["release-candidate-off", [null, "standard", [], null, false, false, { autonomy: true, releaseCandidate: false }]],
    ["both-usage-off", [null, "standard", [], null, false, false, { autonomy: false, releaseCandidate: false }]],
  ];
}

async function captureRules() {
  const { rulesBlock } = await import(lib("rules.mjs"));
  const { KNOWN_PLATFORMS } = await import(lib("constants.mjs"));
  const out = {};
  await withAssertInvocation("/pm-path-goldens/no-such-directory", () => {
    for (const platform of KNOWN_PLATFORMS) {
      for (const [label, [tracker, mode, secondaries, profile = null, spend = false, guard = false, usage]] of rulesCases()) {
        const args = [tracker, mode, secondaries, platform, profile, spend, guard];
        if (usage !== undefined) args.push(usage);
        out[`rules/${platform}--${label}.md`] = rulesBlock(...args);
      }
    }
  });
  return out;
}

/** Candidate paths for the bookkeeping predicates: the record's own files, siblings, and look-alikes. */
const CANDIDATE_PATHS = [
  ".conductor/state.json", ".conductor/render-stamp.json", ".conductor/commit-watch.json", ".conductor/commit-observe.json",
  ".conductor/brief.txt", ".conductor/detours.log", ".conductor/spend/timeline.jsonl", ".conductor/", ".conductor",
  "PROJECT.md", "CLAUDE.md", "docs/.conductor/state.json", "x.conductor/state.json",
];

async function captureValues() {
  const sub = await import(lib("subcommands.mjs"));
  const constants = await import(lib("constants.mjs"));
  const store = await import(lib("store.mjs"));
  const report = await import(lib("save-report.mjs"));
  const effects = await import(lib("verb-effects.mjs"));
  const spendTree = await import(lib("spend-tree.mjs"));
  const watch = await import(lib("commit-watch.mjs"));
  const R = "/pm-path-goldens/root";
  const values = {
    ENGINE_IGNORED: [...sub.ENGINE_IGNORED],
    STATE_DISPLAY_PATH: store.STATE_DISPLAY_PATH,
    STATE_UNCHANGED: report.STATE_UNCHANGED,
    paths: {
      conductorDir: constants.conductorDir(R), statePath: constants.statePath(R), briefPath: constants.briefPath(R),
      renderStampPath: constants.renderStampPath(R), detoursLog: constants.detoursLog(R),
      writeConflictsLog: constants.writeConflictsLog(R), spendDir: spendTree.spendDir(R), commitObservePath: watch.commitObservePath(R),
    },
    predicates: Object.fromEntries(CANDIDATE_PATHS.map((p) => [p, {
      conductorOwnFiles: sub.isConductorOwnFiles([p]), attributionBookkeeping: sub.isAttributionBookkeeping([p]),
    }])),
    VERB_EFFECTS: Object.fromEntries(Object.entries(effects.VERB_EFFECTS).map(([verb, row]) => [verb, row.writes ?? null])),
  };
  return { "values.json": JSON.stringify(values, null, 2) + "\n" };
}

/** One scenario: a fresh temp repository, the steps run in order, each step's status and both streams recorded. */
const SCENARIOS = {
  uninitialized: [["verify-state"], ["render"], ["verify-worktrees"], ["activity"], ["spend"], ["purge-logs"], ["log-detour", "a fix"]],
  initialized: [["init"], ["init"], ["verify-state"], ["verify-worktrees"], ["set-spend-tracking", "on"], ["set-spend-tracking", "off"],
    ["activity"], ["spend"], ["retract-detour", "abcdef1", "--reason", "wrong"], ["log-detour", "a fix"]],
  "state-hand-edited": [["init"], ["@edit-state"], ["verify-state"]],
  "render-stamp-missing": [["init"], ["@remove-render-stamp"], ["verify-state"]],
  "state-corrupt": [["init"], ["@corrupt-state"], ["verify-state"], ["render"], ["update-epic", "x", "--status", "queued"]],
};

function applyHook(cwd, hook) {
  const dir = path.join(cwd, ".conductor");
  if (hook === "@edit-state") {
    const p = path.join(dir, "state.json");
    const s = JSON.parse(fs.readFileSync(p, "utf8"));
    s.hand = "edit";
    fs.writeFileSync(p, JSON.stringify(s, null, 2) + "\n");
  } else if (hook === "@remove-render-stamp") fs.rmSync(path.join(dir, "render-stamp.json"));
  else if (hook === "@corrupt-state") fs.writeFileSync(path.join(dir, "state.json"), "{ not json");
  else throw new Error(`path-goldens: unknown hook ${hook}`);
}

function captureMessages() {
  const out = {};
  let gitignore = "";
  for (const [name, steps] of Object.entries(SCENARIOS)) {
    const cwd = tmpRepo();
    const rows = [];
    for (const step of steps) {
      if (step[0].startsWith("@")) { applyHook(cwd, step[0]); rows.push({ step: step[0] }); continue; }
      const r = invokeEngine(step, { cwd });
      rows.push({ step: step.join(" "), status: r.status,
        stdout: normaliseText(r.stdout, cwd), stderr: normaliseText(r.stderr, cwd) });
    }
    out[name] = rows;
    if (name === "initialized") gitignore = fs.readFileSync(path.join(cwd, ".gitignore"), "utf8");
  }
  return { "messages.json": JSON.stringify(out, null, 2) + "\n", "gitignore.txt": gitignore };
}

/** Every golden, keyed by its path under GOLDEN_DIR. */
export async function captureAll() {
  return { ...(await captureRules()), ...(await captureValues()), ...captureMessages() };
}

export const readGolden = (rel) => fs.readFileSync(path.join(GOLDEN_DIR, rel), "utf8");

async function main() {
  if (!process.argv.includes("--update-golden")) {
    process.stdout.write("usage: node scripts/test/fixtures/path-goldens.mjs --update-golden\n");
    process.exit(2);
  }
  const all = await captureAll();
  fs.rmSync(GOLDEN_DIR, { recursive: true, force: true });
  for (const [rel, text] of Object.entries(all)) {
    fs.mkdirSync(path.dirname(path.join(GOLDEN_DIR, rel)), { recursive: true });
    fs.writeFileSync(path.join(GOLDEN_DIR, rel), text);
  }
  process.stdout.write(`path-goldens: ${Object.keys(all).length} files written\n`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main();
