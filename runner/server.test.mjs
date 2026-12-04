import { test } from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import { handleRequest } from "./server.mjs";

const SECRET = "test-runner-secret";

function invoke(method, url, { headers = {}, body } = {}) {
  const req = Readable.from(body === undefined ? [] : [JSON.stringify(body)]);
  req.method = method;
  req.url = url;
  req.headers = headers;

  return new Promise((resolve) => {
    let status = 200;
    const res = {
      writeHead(s) {
        status = s;
      },
      end(payload) {
        resolve({ status, json: JSON.parse(payload) });
      },
    };
    handleRequest(req, res, SECRET);
  });
}

test("GET /health returns 200 ok", async () => {
  const res = await invoke("GET", "/health");
  assert.equal(res.status, 200);
  assert.deepEqual(res.json, { ok: true });
});

test("POST /run rejects missing or wrong secret", async () => {
  const res = await invoke("POST", "/run", {
    body: { lang: "cpp", code: "", inputs: [] },
  });
  assert.equal(res.status, 401);
});

test("POST /run validates language and inputs", async () => {
  const res = await invoke("POST", "/run", {
    headers: { authorization: `Bearer ${SECRET}` },
    body: { lang: "ruby", code: "puts 1", inputs: [""] },
  });
  assert.equal(res.status, 400);
});
