// scripts/test/unit/checkbox-counter.test.mjs
// openspec-2-compat 2.9 (found by 0.2, verification-2x.txt section 7). pm's task counter matches OpenSpec 2.1.0's TASK_LINE_PATTERN
// (dist/utils/task-progress.js), so an epic over a tasks.md written with `+`, `1.` or `1)` bullets or a `[~]` or `[]` box counts the SAME
// tasks `openspec archive` counts. Before this, pm saw only `-`/`*` bullets with `[ xX]`: on an 8-task probe file OpenSpec counted 8 and pm 4,
// so an epic could read complete while `openspec archive` still warned. Only x or X (padded or not) is DONE; every other marker is open.
// pm's own `<!-- pm:lifecycle -->` exclusion is unchanged and is pm's alone.

import assert from "node:assert/strict";
import { unitTest } from "../fixtures/unit-harness.mjs";
import { countCheckboxText } from "../../lib/epic-progress.mjs";

/** [line, counted (0 or 1), done (0 or 1)] */
const SHAPES = [
  ["- [ ] a", 1, 0], ["- [x] a", 1, 1], ["- [X] a", 1, 1],
  ["* [ ] a", 1, 0], ["* [x] a", 1, 1],
  ["+ [ ] a", 1, 0], ["+ [x] a", 1, 1],
  ["1. [ ] a", 1, 0], ["1. [x] a", 1, 1], ["12. [ ] a", 1, 0], ["123456789. [x] a", 1, 1],
  ["1) [ ] a", 1, 0], ["1) [X] a", 1, 1],
  ["- [~] a", 1, 0], ["- [] a", 1, 0], ["- [ x ] a", 1, 1], ["- [ x] a", 1, 1], ["- [-] a", 1, 0], ["- [!] a", 1, 0],
  ["  - [ ] nested", 1, 0], ["    - [x] nested done", 1, 1], ["\t- [ ] tabbed", 1, 0],
  ["- [x]done", 1, 1], ["-[ ] no space after the bullet", 1, 0],
  ["- [ ](./link) a whitespace-only box before a link still counts", 1, 0],
  // NOT tasks: link bullets, a multi-character label, a number that is not a list marker, a box mid-line.
  ["- [A](https://example.com)", 0, 0], ["- [1](./one)", 0, 0], ["- [ref][id]", 0, 0], ["- [WIP] a", 0, 0], ["- [done] a", 0, 0],
  ["- plain note", 0, 0], ["[ ] no bullet", 0, 0], ["text - [ ] mid line", 0, 0], ["1234567890. [ ] ten digits", 0, 0], ["1 [ ] no dot", 0, 0],
];

for (const [line, counted, done] of SHAPES) {
  unitTest(`checkbox counter: ${JSON.stringify(line)} counts ${counted}, done ${done}`, () => {
    const c = countCheckboxText(`${line}\n`);
    assert.deepEqual([c.total, c.done], [counted, done]);
  });
}

unitTest("checkbox counter: the 8-shape probe file of verification-2x.txt counts 8 with 1 done, as OpenSpec 2.1.0 does", () => {
  const probe = ["- [ ] a", "- [x] b", "* [ ] c", "+ [ ] d", "1. [ ] e", "1) [ ] f", "- [~] g", "- [] h"].join("\n") + "\n";
  const c = countCheckboxText(probe);
  assert.deepEqual([c.total, c.done], [8, 1]);
});

unitTest("checkbox counter: a wrapped task counts once, and a continuation line is not a task", () => {
  const c = countCheckboxText("- [ ] first line of a task\n      that wraps onto a second\n      and a third\n- [x] next\n");
  assert.deepEqual([c.total, c.done], [2, 1]);
});

unitTest("checkbox counter: CRLF line endings count the same as LF", () => {
  const c = countCheckboxText("- [ ] a\r\n1. [x] b\r\n+ [~] c\r\n");
  assert.deepEqual([c.total, c.done], [3, 1]);
});

unitTest("checkbox counter: the lifecycle marker still excludes a task, on every bullet shape, and a marker inside a code span does not", () => {
  const c = countCheckboxText([
    "- [ ] real work", "+ [ ] bookkeeping <!-- pm:lifecycle -->", "1. [x] archive it <!-- pm:lifecycle -->", "- [ ] a task that documents `<!-- pm:lifecycle -->` in a code span",
  ].join("\n") + "\n");
  assert.deepEqual([c.total, c.done, c.excluded], [2, 0, 2]);
});
