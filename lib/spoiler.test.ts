import { test } from "node:test";
import assert from "node:assert/strict";
import { noSpoiler } from "./spoiler.ts";

test("keeps plain hints", () => {
  for (const s of ["Think about what happens when the list is empty.", "Your loop runs O(n^2) times; can you avoid the inner scan?", "Try for each element, remembering what you have seen."])
    assert.equal(noSpoiler(s), s);
});

test("hides code", () => {
  for (const s of ["Use ```python\nx=1```", "seen = set()", "def solve(a):", "return a + b", "for (int i = 0; i < n; i++)", "dp[i] = dp[i-1] + 1", "arr.map(x => x * 2)"])
    assert.match(noSpoiler(s), /hidden/);
});
