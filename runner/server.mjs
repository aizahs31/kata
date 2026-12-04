import http from "node:http";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const PORT = Number(process.env.PORT || 7860);
const SECRET = process.env.RUNNER_SECRET || "";
const COMPILE_MS = 10_000;
const RUN_MS = 5_000;
const MAX_OUT = 65_536;
const MAX_BODY = 262_144;

function execProc(cmd, args, { cwd, input = "", timeoutMs }) {
  return new Promise((resolve) => {
    const start = performance.now();
    const child = spawn(cmd, args, { cwd, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill("SIGKILL");
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      if (stdout.length < MAX_OUT) stdout += chunk.toString("utf8").slice(0, MAX_OUT - stdout.length);
    });
    child.stderr.on("data", (chunk) => {
      if (stderr.length < MAX_OUT) stderr += chunk.toString("utf8").slice(0, MAX_OUT - stderr.length);
    });
    child.on("error", (err) => {
      clearTimeout(timer);
      resolve({ stdout, stderr: err.message, status: "error", ms: Math.round(performance.now() - start) });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      const ms = Math.round(performance.now() - start);
      if (timedOut) {
        resolve({ stdout: "", stderr: `Time limit exceeded (${timeoutMs / 1000}s)`, status: "timeout", ms });
      } else {
        resolve({ stdout, stderr, status: code === 0 ? "ok" : "error", ms });
      }
    });

    child.stdin.end(input);
  });
}

async function runBatch(lang, code, inputs) {
  const dir = await mkdtemp(join(tmpdir(), "kata-"));
  try {
    let runCmd;
    let runArgs;

    if (lang === "cpp") {
      await writeFile(join(dir, "main.cpp"), code, "utf8");
      const comp = await execProc("g++", ["-O2", "-std=c++17", "main.cpp", "-o", "main"], { cwd: dir, timeoutMs: COMPILE_MS });
      if (comp.status !== "ok") {
        const msg = comp.stderr || "Compilation failed.";
        return inputs.map(() => ({ stdout: "", stderr: msg, status: "error", ms: comp.ms }));
      }
      runCmd = "./main";
      runArgs = [];
    } else {
      await writeFile(join(dir, "Main.java"), code, "utf8");
      const comp = await execProc("javac", ["Main.java"], { cwd: dir, timeoutMs: COMPILE_MS });
      if (comp.status !== "ok") {
        const msg = comp.stderr || "Compilation failed.";
        return inputs.map(() => ({ stdout: "", stderr: msg, status: "error", ms: comp.ms }));
      }
      runCmd = "java";
      runArgs = ["-Xmx256m", "-cp", dir, "Main"];
    }

    const results = [];
    for (const input of inputs) {
      results.push(await execProc(runCmd, runArgs, { cwd: dir, input, timeoutMs: RUN_MS }));
    }
    return results;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > MAX_BODY) {
        req.destroy();
        reject(new Error("Payload too large"));
      }
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch {
        reject(new Error("Invalid JSON"));
      }
    });
    req.on("error", reject);
  });
}

export async function handleRequest(req, res, secret = SECRET) {
  const send = (status, data) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(data));
  };

  if (req.method === "GET" && req.url === "/health") return send(200, { ok: true });
  if (req.method !== "POST" || req.url !== "/run") return send(404, { error: "Not found" });

  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    return send(401, { error: "Unauthorized" });
  }

  try {
    const { lang, code, inputs } = await readJson(req);
    if (lang !== "cpp" && lang !== "java") return send(400, { error: "Unsupported language" });
    if (typeof code !== "string" || code.length > 100_000) return send(400, { error: "Invalid code" });
    if (!Array.isArray(inputs) || inputs.length > 15 || inputs.some((x) => typeof x !== "string")) {
      return send(400, { error: "Invalid inputs" });
    }
    const results = await runBatch(lang, code, inputs);
    return send(200, { results });
  } catch (err) {
    return send(400, { error: err instanceof Error ? err.message : "Bad request" });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = http.createServer((req, res) => handleRequest(req, res));
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`kata-runner listening on :${PORT}`);
  });
}
