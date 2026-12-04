export type Lang = "python" | "cpp" | "java";
export type RunResult = { stdout: string; stderr: string; status: "ok" | "error" | "timeout"; ms: number };

const PY_TIMEOUT_MS = 5000;
const PY_LOAD_MS = 20000; // a fresh worker first downloads/boots Pyodide
let worker: Worker | null = null;
let warm = false;
let nextId = 0;

function runOnePython(code: string, input: string): Promise<RunResult> {
  if (!worker) {
    worker = new Worker("/py-worker.js", { type: "module" });
    warm = false;
  }
  const w = worker;
  const id = nextId++;
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      // Infinite loop: the only way out is killing the worker. The next run loads a fresh one.
      w.terminate();
      if (worker === w) worker = null;
      resolve({ stdout: "", stderr: `Time limit exceeded (${PY_TIMEOUT_MS / 1000}s)`, status: "timeout", ms: PY_TIMEOUT_MS });
    }, PY_TIMEOUT_MS + (warm ? 0 : PY_LOAD_MS));
    w.addEventListener("message", function done(e: MessageEvent) {
      if (e.data.id !== id) return;
      w.removeEventListener("message", done);
      clearTimeout(timer);
      warm = true;
      resolve(e.data);
    });
    w.postMessage({ id, code, input });
  });
}

// onResult fires as each input finishes, so the UI can show tests completing one by one.
export async function runProgram(lang: Lang, code: string, inputs: string[], onResult?: (i: number, r: RunResult) => void): Promise<RunResult[]> {
  if (lang !== "python") {
    const res = await fetch("/api/run", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lang, code, inputs }),
    });
    const data = (await res.json()) as { results?: RunResult[]; error?: string };
    if (!res.ok || !data.results) {
      throw new Error(data.error || "Runner request failed.");
    }
    data.results.forEach((r, i) => onResult?.(i, r));
    return data.results;
  }
  const results: RunResult[] = [];
  for (const input of inputs) {
    const r = await runOnePython(code, input);
    onResult?.(results.length, r);
    results.push(r);
  }
  return results;
}
