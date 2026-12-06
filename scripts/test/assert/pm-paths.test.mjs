// scripts/test/assert/pm-paths.test.mjs
// openspec-2-compat 2.2 (pm-paths-resolver). The half of pm-paths.mjs that touches the disk or reads source: `hasRecordDir`, and the
// property that makes the module safe to import from anywhere: it is a LEAF (Node built-ins only, no engine import).

import "../fixtures/assert-git-shim.mjs";
import "../fixtures/record-isolation.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { hasRecordDir } from "../../lib/pm-paths.mjs";
import { tmpRepo } from "../fixtures/helpers.mjs";
import { engineCode } from "../fixtures/source-code.mjs";

test("pm-paths: hasRecordDir is true only once the record directory exists, and per root", () => {
  const a = tmpRepo();
  const b = tmpRepo();
  assert.equal(hasRecordDir(a), false);
  fs.mkdirSync(path.join(a, ".conductor"));
  assert.equal(hasRecordDir(a), true);
  assert.equal(hasRecordDir(b), false, "a second root in the same process answers for itself");
  fs.mkdirSync(path.join(b, "conductor"));
  assert.equal(hasRecordDir(b), false, "a look-alike name is not the record directory");
});

test("pm-paths: the module is a leaf, importing Node built-ins only", () => {
  const code = engineCode("scripts/lib/pm-paths.mjs");
  const specifiers = [...code.matchAll(/\bimport\b[^;]*?\bfrom\s*["']([^"']+)["']|\bimport\s*["']([^"']+)["']/g)].map((m) => m[1] || m[2]);
  assert.deepEqual(specifiers.sort(), ["node:fs", "node:path"]);
  assert.ok(!/\brequire\s*\(|\bimport\s*\(/.test(code), "no require and no dynamic import");
});
