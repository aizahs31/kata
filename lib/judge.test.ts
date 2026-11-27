import { test } from "node:test";
import assert from "node:assert/strict";
import { matches } from "./judge.ts";

test("matches ignores trailing whitespace and blank lines", () => {
  assert.ok(matches("1 2 3 \r\n4\n\n", "1 2 3\n4"));
  assert.ok(matches("", "\n"));
  assert.ok(!matches("1 2", "1  2"));
  assert.ok(!matches("true", "false"));
  assert.ok(!matches(" x", "x")); // leading space matters
});
