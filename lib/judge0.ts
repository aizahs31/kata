import { setTimeout as delay } from "node:timers/promises";
import type { RunResult } from "./run";

type Submission = {
  token: string;
  status: { id: number; description: string };
  stdout?: string;
  stderr?: string;
  compile_output?: string;
  message?: string;
  time?: string;
};

export async function runJudge0(url: string, lang: "cpp" | "java", code: string, inputs: string[]): Promise<RunResult[]> {
  if (!inputs.length) return [];
  const signal = AbortSignal.timeout(60_000);
  const headers = new Headers({ "Content-Type": "application/json" });
  if (process.env.JUDGE0_TOKEN) headers.set("X-Auth-Token", process.env.JUDGE0_TOKEN);

  async function batch(query: string, body?: string) {
    const res = await fetch(`${url}/submissions/batch?base64_encoded=true${query}`, {
      method: body ? "POST" : "GET", headers, body, signal, cache: "no-store",
    });
    if (!res.ok) throw new Error(`Judge0 HTTP ${res.status}`);
    return res.json();
  }

  const source_code = Buffer.from(code).toString("base64");
  const submissions = inputs.map(input => ({
    source_code, language_id: lang === "cpp" ? 105 : 91, stdin: Buffer.from(input).toString("base64"),
    cpu_time_limit: 5, enable_network: false,
  }));
  const created: { token: string }[] = await batch("", JSON.stringify({ submissions }));
  if (created.length !== inputs.length || created.some(item => !item.token)) {
    throw new Error("Judge0 rejected submissions");
  }
  const tokens = created.map(item => item.token);
  const decode = (value?: string) => Buffer.from(value || "", "base64").toString();
  for (;;) {
    await delay(1000, undefined, { signal });
    const data: { submissions: Submission[] } = await batch(`&tokens=${tokens.join(",")}`);
    const ordered = tokens.map(token => {
      const result = data.submissions.find(item => item.token === token);
      if (!result?.status?.id) throw new Error("Missing Judge0 result");
      return result;
    });
    if (ordered.some(item => item.status.id <= 2)) continue;
    return ordered.map(item => ({
      status: item.status.id === 3 ? "ok" : item.status.id === 5 ? "timeout" : "error",
      stdout: decode(item.stdout),
      stderr: decode(item.compile_output || item.stderr || item.message) || (item.status.id === 3 ? "" : item.status.description),
      ms: Math.round(Number(item.time || 0) * 1000),
    }));
  }
}
