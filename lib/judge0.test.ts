import assert from "node:assert/strict";
import { test } from "node:test";
import { runJudge0 } from "./judge0.ts";

test("Judge0 polls queued jobs and restores input order", async t => {
  const replies = [
    [{ token: "a" }, { token: "b" }],
    { submissions: [{ token: "a", status: { id: 1 } }, { token: "b", status: { id: 2 } }] },
    { submissions: [
      { token: "b", status: { id: 6 }, compile_output: "YmFk" },
      { token: "a", status: { id: 3 }, stdout: "b2s=", time: "0.012" },
    ] },
  ];
  t.mock.method(globalThis, "fetch", () => Response.json(replies.shift()));
  assert.deepEqual(await runJudge0("https://example.test", "cpp", "code", ["1", "2"]), [
    { status: "ok", stdout: "ok", stderr: "", ms: 12 },
    { status: "error", stdout: "", stderr: "bad", ms: 0 },
  ]);
});

test("Judge0 rejects a batch when one submission lacks a token", async t => {
  t.mock.method(globalThis, "fetch", () => Response.json([{ token: "a" }, {}]));
  await assert.rejects(
    runJudge0("https://example.test", "java", "code", ["1", "2"]),
    /Judge0 rejected submissions/,
  );
});
