// scripts/test/assert/openspec-brief-cap.test.mjs
// openspec-2-compat 3.7(b): the session brief stays within BRIEF_BYTE_CAP in the FULLEST brief fixture with the support line present.
// The support line is an OBLIGATION line (never cut by the fitter), so the guard is that adding it to a brief whose lists are already being
// shortened still lands the SENT brief under the cap, whole, and that the same line is what reaches the session.

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { tmpRepo, run, readState, writeState } from "../fixtures/assert-harness.mjs";
import { BRIEF_BYTE_CAP } from "../../lib/session-cost.mjs";

const briefOf = (cwd, env) => JSON.parse(run(["brief"], { cwd, env })).hookSpecificOutput.additionalContext;
const bytes = (s) => Buffer.byteLength(s, "utf8");

test("3.7b the brief with the OpenSpec support line, over a record big enough to be shortened, is within BRIEF_BYTE_CAP and carries the line whole", () => {
  const cwd = tmpRepo();
  run(["init"], { cwd });
  fs.mkdirSync(path.join(cwd, "openspec"), { recursive: true });
  run(["write-rules"], { cwd });
  // The fullest fixture: 300 releases with a long intent each, so the plain brief is over the cap and the fitter must shorten the lists.
  const state = readState(cwd);
  state.releases = Array.from({ length: 300 }, (_, i) => ({ id: `r${i}`, intent: `release ${i} ${"y".repeat(100)}`, deferred: [] }));
  writeState(cwd, state);
  const env = { PM_OPENSPEC_VERSION: "1.17.0" };
  const brief = briefOf(cwd, env);
  const line = brief.split("\n").find((l) => l.includes("support OpenSpec 2.x only"));
  assert.ok(line, "the support line is present (the installed major is 1)");
  assert.ok(line.includes("1.17.0"));
  assert.ok(bytes(line) <= 400, `the support line is one short line (${bytes(line)} bytes)`);
  assert.ok(brief.includes("shortened"), "the premise: the record is over the cap, so the fitter shortened lists");
  assert.ok(bytes(brief) <= BRIEF_BYTE_CAP, `${bytes(brief)} bytes against the ${BRIEF_BYTE_CAP}-byte cap`);
  // Non-vacuity: the same record under 2.x has no line, and is smaller by about the line.
  const quiet = briefOf(cwd, { PM_OPENSPEC_VERSION: "2.1.0" });
  assert.doesNotMatch(quiet, /support OpenSpec 2\.x only/);
  assert.ok(bytes(quiet) <= BRIEF_BYTE_CAP);
});
