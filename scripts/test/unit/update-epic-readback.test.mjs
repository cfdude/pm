// scripts/test/unit/update-epic-readback.test.mjs
// openspec-2-compat R.8 (the surviving 2.6 mutant). `update-epic --attribute-commit` reads the record BACK after render() and refuses to
// report success when the commit is not in it. No real writer can be forged to undo a save in-process, so the store is faked: its
// writeRecord lands the save and then strips the attribution, exactly what a concurrent writer's overwrite would do. The refusal's TEXT is
// asserted, including the record path it names, so a wrong path in that sentence fails here (the 2.6 mutant: `state.json` -> `state.jsn`).

import assert from "node:assert/strict";
import { memoryStore } from "../../lib/store.mjs";
import { invokeEngine } from "../fixtures/assert-harness.mjs";
import { fakeGit } from "../fixtures/fake-git.mjs";
import { recordWithEpic, unitTest } from "../fixtures/unit-harness.mjs";


// The git double resolves the one commit these tests attribute; `memoryEngine` cannot, so the invocation is built directly over the same store.
const SHA = "a27f29eb803bb3f271f7fc0a348402491c944532";
const git = () => ({ ...fakeGit({ noRepository: true }), batchCheckCommits: (asked) => asked.split("\n").filter(Boolean).map(() => `${SHA} commit 100`).join("\n") + "\n" });
const attribute = (store) => invokeEngine(["update-epic", "e1", "--attribute-commit", SHA], { cwd: "/pm-unit-rung/no-such-directory", store, git: git() });

unitTest("--attribute-commit refuses, naming the record file, when the read-back does not hold the commit", () => {
  const store = memoryStore(recordWithEpic());
  const realWrite = store.writeRecord.bind(store);
  store.writeRecord = (state, opts) => {
    const out = realWrite(state, opts);
    for (const e of store.record().epics) e.attributedCommits = [];
    return out;
  };
  const r = attribute(store);
  assert.notEqual(r.status, 0, "a read-back that lacks the commit is refused");
  const text = r.stderr + r.stdout;
  assert.match(text, /--attribute-commit wrote /);
  assert.match(text, new RegExp(`${SHA} is NOT in \\S*state\\.json afterwards`));
  assert.match(text, /NOTHING has been recorded for those commits/);
});

unitTest("--attribute-commit with an honest store reports success and prints no refusal", () => {
  const store = memoryStore(recordWithEpic());
  const r = attribute(store);
  assert.equal(r.status, 0, r.stderr);
  assert.doesNotMatch(r.stderr + r.stdout, /NOT in/);
  assert.deepEqual(store.record().epics[0].attributedCommits, [SHA]);
});
