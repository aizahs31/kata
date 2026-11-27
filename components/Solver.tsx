"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import CodeEditor from "./CodeEditor";
import { runProgram, type Lang, type RunResult } from "@/lib/run";
import { matches } from "@/lib/judge";
import type { Question } from "@/lib/types";
import { BeltChip, BeltStrip } from "./Belt";
import { createClient } from "@/lib/supabase/client";
import { checkCode, type CheckResult } from "@/app/actions";
import Button, { btn } from "./Button";
import Spinner from "./Spinner";
import ChecksPanel from "./ChecksPanel";

const LABELS: Record<Lang, string> = { python: "Python", cpp: "C++", java: "Java" };
const EMPTY = { prefix: "", starter: "", suffix: "" };

export default function Solver({ question, canEdit }: { question: Question; canEdit: boolean }) {
  const langs = Object.keys(LABELS) as Lang[];
  const [lang, setLang] = useState<Lang>(langs.find((l) => question.block_code[l]) ?? "python");
  const block = question.block_code[lang] ?? EMPTY;
  const [code, setCode] = useState<Partial<Record<Lang, string>>>({});
  const middle = code[lang] ?? block.starter;

  const [tab, setTab] = useState<"run" | "tests" | "checks">("tests");
  const [open, setOpen] = useState(true);
  const [stdin, setStdin] = useState(question.tests[0]?.input ?? "");
  const [runOut, setRunOut] = useState<RunResult | null>(null);
  const [results, setResults] = useState<RunResult[] | null>(null);
  const [banner, setBanner] = useState(false);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  // While Run Tests is going: results so far, filled in one by one.
  const [live, setLive] = useState<RunResult[] | null>(null);
  const [error, setError] = useState("");
  const [hiddenInputs, setHiddenInputs] = useState<string[] | null>(null);
  const [hiddenOk, setHiddenOk] = useState<boolean[]>([]);
  const [check, setCheck] = useState<CheckResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState("");
  const [checkedKey, setCheckedKey] = useState("");

  // "Previously viewed" on the home page. Done here, not in the server page, so link prefetches don't count as views.
  useEffect(() => {
    createClient().from("question_views").upsert({ question_id: question.id, viewed_at: new Date().toISOString() }).then(({ error }) => {
      if (error) console.warn("Could not save view:", error.message);
    });
  }, [question.id]);

  // Runs after every Run Tests; skips the AI call when code and score are unchanged (daily quota).
  async function runChecks(passed: number, total: number) {
    const key = `${lang}|${passed}/${total}|${middle}`;
    if (key === checkedKey) return;
    setChecking(true);
    setCheck(null);
    setCheckError("");
    const { result, error } = await checkCode(question.slug, lang, middle, passed, total);
    if (result) setCheckedKey(key);
    setCheckError(error ?? "");
    setCheck(result ?? null);
    setChecking(false);
  }

  async function run(inputs: string[], done: (r: RunResult[]) => void | Promise<void>, onResult?: (i: number, r: RunResult) => void) {
    setBusy(true);
    setError("");
    try {
      await done(await runProgram(lang, block.prefix + middle + block.suffix, inputs, onResult));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
      setLive(null);
    }
  }

  const visible = question.tests.length;
  // Hidden tests: we run their inputs here, but only the DB knows the expected outputs (check_hidden).
  async function runTests(r: RunResult[]) {
    const hidden = r.slice(visible);
    let verdicts: boolean[] = [];
    if (hidden.length) {
      const { data, error } = await createClient().rpc("check_hidden", { q_slug: question.slug, outputs: hidden.map((h) => (h.status === "ok" ? h.stdout : null)) });
      if (error) throw new Error(error.message);
      verdicts = data as boolean[];
    }
    setHiddenOk(verdicts);
    setResults(r);
    setSelected(0);
    setBanner(true);
    const passed = r.filter((x, i) => x.status === "ok" && (i < visible ? matches(x.stdout, question.tests[i].expected) : verdicts[i - visible])).length;
    runChecks(passed, r.length);
  }

  async function runAllTests() {
    setBanner(false);
    setResults(null);
    setLive([]);
    let hidden = hiddenInputs;
    if (!hidden) {
      const { data, error } = await createClient().rpc("hidden_inputs", { q_slug: question.slug });
      if (error) {
        setLive(null);
        return setError(error.message);
      }
      hidden = (data ?? []) as string[];
      setHiddenInputs(hidden);
    }
    run([...question.tests.map((t) => t.input), ...hidden], runTests, (i, r) => setLive((prev) => [...(prev ?? []).slice(0, i), r]));
  }

  const testing = live !== null;
  // Row icon: spinner while waiting or running, a grey dot for a finished hidden test (judged at the end), else pass/fail.
  function rowIcon(i: number) {
    if (!testing) return results?.[i] ? <StatusIcon ok={ok(i)} /> : null;
    const r = live[i];
    if (!r) return <span className={i === live.length ? "text-plum" : "text-zinc-400"}><Spinner /></span>;
    if (i >= visible) return <span role="img" aria-label="ran, waiting for verdict" className="size-3 rounded-full bg-zinc-400" />;
    return <StatusIcon ok={r.status === "ok" && matches(r.stdout, question.tests[i].expected)} />;
  }

  const ok = (i: number) => {
    const r = results?.[i];
    if (!r || r.status !== "ok") return false;
    return i < visible ? matches(r.stdout, question.tests[i].expected) : !!hiddenOk[i - visible];
  };
  const total = visible + (hiddenInputs?.length ?? 0);
  const passed = results ? results.filter((_, i) => ok(i)).length : 0;
  const sel = results?.[selected];
  const allPassed = !!results && passed === results.length;
  // Green only when every test passes and the AI checks pass too.
  const checksOk = !!check && !checking && check.is_optimal && check.logic_issues.length === 0;

  return (
    <div className="flex h-screen flex-col">
      <header className="flex h-[68px] shrink-0 items-center border-b-[3px] border-ink">
        <Link href="/" className="flex items-center gap-4 pl-11">
          <span aria-hidden className="grid size-9 place-items-center bg-fail-line font-display text-lg font-bold text-white">k</span>
          <span className="font-display text-[17px] font-bold">kata</span>
        </Link>
        <span className="mx-6 h-6 border-l border-zinc-300" />
        <span className="truncate font-display text-sm font-medium">{question.title}</span>
        {canEdit && <Link href={`/q/${question.slug}/edit`} className="ml-8 font-display text-sm font-medium underline">Edit question</Link>}
        <Elapsed />
        <Link href="/" className="grid h-full w-[165px] place-items-center bg-black font-display text-[17px] font-medium text-white transition-colors hover:bg-zinc-800 active:bg-zinc-700">Exit</Link>
      </header>

      <div className="flex min-h-0 flex-1">
        <article className="w-[35%] shrink-0 overflow-y-auto border-r-[3px] border-ink px-11 py-8 text-[16.5px] leading-[1.55] text-[#222] [&_code]:border [&_code]:border-ink [&_code]:px-2 [&_code]:font-mono [&_code]:text-[15px] [&_h3]:mt-8 [&_h3]:font-bold [&_li]:ml-6 [&_ol]:list-decimal [&_p]:my-4 [&_ul]:list-disc [&_pre]:my-2 [&_pre]:border-[3px] [&_pre]:border-ink [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-[14px] [&_pre_code]:border-0 [&_pre_code]:px-0">
          <div className="flex items-center justify-between border-b border-zinc-300 pb-5">
            <div className="flex flex-col gap-2">
              <h1 className="font-display text-[17px] font-bold text-zinc-500">{question.difficulty ?? "Challenge"}</h1>
              {question.belt && <span className="flex flex-wrap items-center gap-3"><BeltStrip belt={question.belt} /><BeltChip belt={question.belt} count={question.belt_count} /></span>}
            </div>
            {question.source_url && (
              <a href={question.source_url} target="_blank" rel="noopener noreferrer" className={btn("muted", "sm")}>
                Open on {question.source === "gfg" ? "GeeksforGeeks" : "LeetCode"}
              </a>
            )}
          </div>
          <div dangerouslySetInnerHTML={{ __html: question.description_html }} />
        </article>

        <section className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-[76px] shrink-0 items-center border-b-[3px] border-ink bg-panel px-6">
            <div className="relative">
              <label className="sr-only" htmlFor="lang">Language</label>
              <select id="lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)} className="h-[38px] w-[210px] appearance-none border-[3px] border-zinc-400 bg-panel pl-5 font-display text-[15px] font-medium uppercase tracking-wide text-zinc-500">
                {langs.map((l) => <option key={l} value={l}>{LABELS[l]}</option>)}
              </select>
              <Chevron className="pointer-events-none absolute top-1/2 right-4 size-3.5 -translate-y-1/2 text-zinc-500" />
            </div>
            <button aria-label="Reset code" title="Reset code" onClick={() => setCode({ ...code, [lang]: block.starter })} className="ml-auto p-2">
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5M20 20v-4h-4" /></svg>
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-auto">
            <CodeEditor key={lang} lang={lang} prefix={block.prefix} suffix={block.suffix} value={middle} onChange={(m) => setCode({ ...code, [lang]: m })} />
          </div>

          <div className={`flex shrink-0 flex-col border-t-[3px] border-ink ${open ? "h-[45%]" : ""}`}>
            <div role="tablist" className="flex h-[42px] shrink-0 items-stretch border-b-[3px] border-ink bg-panel font-display text-[16px] font-medium">
              {(["run", "tests", "checks"] as const).map((t) => (
                <button key={t} role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setOpen(true); }} className={`px-8 ${tab === t ? "bg-lavender-light" : ""}`}>
                  {t === "run" ? "Run" : t === "tests" ? "Run Tests" : "Checks"}
                </button>
              ))}
              <button aria-label={open ? "Collapse panel" : "Expand panel"} onClick={() => setOpen(!open)} className="ml-auto px-6">
                <Chevron className={`size-4 ${open ? "" : "rotate-180"}`} />
              </button>
            </div>

            {open && (
              <>
                {error && <p role="alert" className="border-y-[3px] border-fail-line bg-fail p-3 text-center font-display font-medium">{error}</p>}
                {tab === "tests" && banner && results && (
                  <p role="status" className={`relative shrink-0 border-y-[3px] py-3 text-center font-display text-[17px] font-medium ${allPassed && checksOk ? "border-pass-line bg-pass" : "border-fail-line bg-fail"}`}>
                    You have passed {passed}/{results.length} tests{allPassed && !checksOk && (checking ? ", checks running…" : checkError ? ", but checks could not run" : ", but checks did not pass")}
                    <button onClick={() => setBanner(false)} className="absolute top-1/2 right-6 -translate-y-1/2 text-[15px] italic underline">Dismiss</button>
                  </p>
                )}

                {tab === "checks" ? (
                  <div className="min-h-0 flex-1 overflow-y-auto">
                    <ChecksPanel check={check} checking={checking} error={checkError} />
                  </div>
                ) : tab === "run" ? (
                  <div className="flex min-h-0 flex-1 gap-6 overflow-y-auto p-6">
                    <div className="flex flex-1 flex-col gap-2">
                      <label htmlFor="stdin" className="font-display font-medium">Input</label>
                      <textarea id="stdin" value={stdin} onChange={(e) => setStdin(e.target.value)} className="min-h-24 flex-1 border-[3px] border-ink p-3 font-mono text-sm" />
                      <Button className="self-start" busy={busy && !testing} disabled={busy} onClick={() => run([stdin], ([r]) => setRunOut(r))}>{busy && !testing ? "Running…" : <><Play />Run</>}</Button>
                    </div>
                    <Box label="Output" text={runOut ? runOut.stdout + runOut.stderr : ""} />
                  </div>
                ) : (
                  <div className="flex min-h-0 flex-1">
                    <div className="w-[225px] shrink-0 overflow-y-auto border-r-[3px] border-zinc-300 bg-panel">
                      <div className="px-6 py-5">
                        <Button busy={testing} disabled={busy} onClick={runAllTests}>{testing ? "Running…" : <><Play />Run Tests</>}</Button>
                      </div>
                      {Array.from({ length: Math.max(total, visible) }, (_, i) => (
                        <button key={i} onClick={() => setSelected(i)} className={`flex w-full items-center gap-3 px-6 py-3 text-left font-display text-[15px] ${selected === i ? "border-y border-zinc-300 bg-white font-bold" : ""}`}>
                          Test Case {i + 1}
                          {rowIcon(i)}
                        </button>
                      ))}
                      {!hiddenInputs && <p className="px-6 py-3 text-sm text-zinc-500">Hidden tests load when you run.</p>}
                    </div>
                    <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
                      {selected < visible ? (<>
                        <Box label="Input" text={question.tests[selected]?.input ?? ""} />
                        <Box label="Expected Output" text={question.tests[selected]?.expected ?? ""} />
                        {sel && <Box label={sel.status === "timeout" ? "Output (time limit exceeded)" : "Output"} text={sel.stdout + sel.stderr} />}
                      </>) : (
                        <p className="font-display text-[17px]">
                          Hidden test case: input and expected output are not shown.
                          {sel && <><br /><strong>{ok(selected) ? "Passed." : sel.status === "timeout" ? "Time limit exceeded." : sel.status === "error" ? "Runtime error." : "Wrong answer."}</strong></>}
                        </p>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function Elapsed() {
  const [s, setS] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="ml-auto flex items-center gap-3 pr-8 font-display text-[17px] font-bold" aria-label="Time spent">
      <svg viewBox="0 0 24 24" className="size-6" fill="#fde9b0" stroke="#5c4b7d" strokeWidth="1.5"><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" fill="none" /></svg>
      {Math.floor(s / 60)}m {s % 60}s
    </span>
  );
}

function Play() {
  return <span aria-hidden className="text-xs">▶</span>;
}

function StatusIcon({ ok }: { ok: boolean }) {
  return (
    <svg role="img" aria-label={ok ? "passed" : "failed"} viewBox="0 0 24 24" className="size-5 shrink-0">
      <circle cx="12" cy="12" r="11" fill={ok ? "#43a047" : "#d32f2f"} />
      <path d={ok ? "M7 12.5l3.2 3.2L17 9" : "M8 8l8 8M16 8l-8 8"} stroke="white" strokeWidth="2.5" fill="none" strokeLinecap="round" />
    </svg>
  );
}

function Chevron({ className }: { className: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="3"><path d="M5 9l7 7 7-7" /></svg>;
}

function Box({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex flex-1 flex-col gap-3">
      <span className="font-display text-[17px] font-medium">{label}</span>
      <pre className="min-h-[60px] max-w-[460px] overflow-auto border-[3px] border-ink p-4 font-mono text-[14px] whitespace-pre-wrap">{text}</pre>
    </div>
  );
}
