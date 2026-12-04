import { test } from "node:test";
import assert from "node:assert/strict";
import { BELTS, beltIndex } from "./belts.ts";

test("beltIndex resolves case-insensitive belt names", () => {
  assert.equal(beltIndex("Yellow"), 0);
  assert.equal(beltIndex("blue"), 4);
  assert.equal(beltIndex("  Purple "), 3);
  assert.equal(beltIndex("Black"), -1);
  assert.equal(beltIndex(null), -1);
  assert.equal(BELTS.length, 5);
});
