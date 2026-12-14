import { NextResponse, type NextRequest } from "next/server";
import { runJudge0 } from "@/lib/judge0";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const runnerUrl = process.env.RUNNER_URL?.replace(/\/$/, "");
  const judgeUrl = process.env.JUDGE0_URL?.replace(/\/$/, "");
  if (!judgeUrl && !runnerUrl) {
    return NextResponse.json({ error: "RUNNER_URL is not configured." }, { status: 503 });
  }

  let body: { lang?: unknown; code?: unknown; inputs?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { lang, code, inputs } = body;
  if (lang !== "cpp" && lang !== "java") {
    return NextResponse.json({ error: "Only C++ and Java run on the runner server." }, { status: 400 });
  }
  if (typeof code !== "string" || code.length > 100_000) {
    return NextResponse.json({ error: "Invalid code." }, { status: 400 });
  }
  if (!Array.isArray(inputs) || inputs.length > 15 || inputs.some((x) => typeof x !== "string")) {
    return NextResponse.json({ error: "Invalid inputs." }, { status: 400 });
  }

  if (judgeUrl) {
    try {
      const results = await runJudge0(judgeUrl, lang, code, inputs);
      return NextResponse.json({ results });
    } catch (error) {
      console.error("Judge0 request failed", error);
      return NextResponse.json({ error: "Judge0 could not complete the run." }, { status: 502 });
    }
  }

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.RUNNER_SECRET) {
    headers.Authorization = `Bearer ${process.env.RUNNER_SECRET}`;
  }

  try {
    const res = await fetch(`${runnerUrl}/run`, {
      method: "POST",
      headers,
      body: JSON.stringify({ lang, code, inputs }),
      signal: AbortSignal.timeout(60_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return NextResponse.json({ error: data.error || `Runner returned HTTP ${res.status}` }, { status: 502 });
    }
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json(
      { error: `Could not reach runner at ${runnerUrl}: ${e instanceof Error ? e.message : String(e)}` },
      { status: 502 },
    );
  }
}
