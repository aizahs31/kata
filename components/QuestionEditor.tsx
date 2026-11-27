"use client";

import { useState } from "react";
import Link from "next/link";
import { saveQuestion } from "@/app/actions";
import { fillWithAi } from "@/lib/fill";
import Button from "./Button";
import type { Lang } from "@/lib/run";
import { TOTAL_TESTS, VISIBLE_TESTS, type Block, type Question, type TestCase } from "@/lib/types";

const LANGS: [Lang, string][] = [["python", "Python"], ["cpp", "C++"], ["java", "Java"]];
const EMPTY: Block = { prefix: "", starter: "", suffix: "" };
const field = "border-[3px] border-ink p-2 font-mono text-sm";

export default function QuestionEditor({ question }: { question: Question & { published: boolean } }) {
  const [title, setTitle] = useState(question.title);
  const [description, setDescription] = useState(question.description_html);
  const [tests, setTests] = useState<TestCase[]>(question.tests.length ? question.tests : Array.from({ length: TOTAL_TESTS }, () => ({ input: "", expected: "" })));
  const [blocks, setBlocks] = useState(question.block_code);
  const [lang, setLang] = useState<Lang>("python");
  const [published, setPublished] = useState(question.published);
  const [difficulty, setDifficulty] = useState(question.difficulty ?? "");
  const [status, setStatus] = useState("");
  const [filling, setFilling] = useState(false);
  const [saving, setSaving] = useState(false);

  async function fill() {
    setFilling(true);
    const { draft, tests, failed, error } = await fillWithAi(question.slug, setStatus);
    if (draft && tests) {
      setTitle(draft.title);
      setDifficulty(draft.difficulty);
      setDescription(draft.description_html);
      setBlocks(draft.block_code);
      setTests(tests);
    }
    setStatus(error ?? (failed ? `Filled. ${failed} test(s) have no expected output because the reference solution failed on them: fix them, then Save.` : "Filled. Review everything, then Save."));
    setFilling(false);
  }

  const block = blocks[lang] ?? EMPTY;
  const setBlock = (k: keyof Block, v: string) => setBlocks({ ...blocks, [lang]: { ...block, [k]: v } });
  const setTest = (i: number, k: keyof TestCase, v: string) => setTests(tests.map((t, j) => (j === i ? { ...t, [k]: v } : t)));

  async function save() {
    setSaving(true);
    setStatus("Saving…");
    const { error } = await saveQuestion(question.slug, { title, description_html: description, difficulty, published, tests, block_code: blocks });
    setStatus(error ?? "Saved.");
    setSaving(false);
  }

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-6 py-10">
      <div className="flex items-center gap-4">
        <h1 className="font-display text-2xl font-bold">Edit question</h1>
        <Button size="sm" className="ml-auto" onClick={fill} busy={filling} disabled={saving}>{filling ? "Filling…" : "Fill with AI"}</Button>
        <Link href={`/q/${question.slug}`} className="underline">Open solve page</Link>
      </div>

      {/* Locked while AI fills, so edits are not overwritten. */}
      <fieldset disabled={filling} className="flex flex-col gap-8 disabled:opacity-60">
      <label className="flex flex-col gap-1 font-medium">Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} className="border-[3px] border-ink p-2 font-normal" />
      </label>

      <label className="flex flex-col gap-1 font-medium">Difficulty
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-48 border-[3px] border-ink p-2 font-normal">
          <option value="">Not set</option>
          <option>Easy</option>
          <option>Medium</option>
          <option>Hard</option>
        </select>
      </label>

      <label className="flex flex-col gap-1 font-medium">Description (HTML: &lt;p&gt;, &lt;code&gt;, &lt;ul&gt;, &lt;h3&gt; …)
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={10} className={field} />
      </label>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-display text-lg font-bold">Block code</legend>
        <p className="text-sm text-zinc-600">The top and bottom parts are locked for the solver. Leave all three empty to skip a language.</p>
        <div role="tablist" className="flex gap-2">
          {LANGS.map(([l, name]) => (
            <button key={l} type="button" role="tab" aria-selected={lang === l} onClick={() => setLang(l)} className={`border-[3px] border-ink px-4 py-1 font-display font-medium ${lang === l ? "bg-lavender-light" : ""}`}>{name}</button>
          ))}
        </div>
        {(["prefix", "starter", "suffix"] as const).map((k) => (
          <label key={k} className="flex flex-col gap-1 text-sm font-medium">
            {k === "prefix" ? "Locked top (imports, input reading)" : k === "starter" ? "Editable starter code" : "Locked bottom (call + print)"}
            <textarea value={block[k]} onChange={(e) => setBlock(k, e.target.value)} rows={k === "starter" ? 6 : 5} spellCheck={false} className={field} />
          </label>
        ))}
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 font-display text-lg font-bold">Test cases</legend>
        <p className="text-sm text-zinc-600">Every question needs exactly {TOTAL_TESTS} tests ({tests.length}/{TOTAL_TESTS} now). The first {VISIBLE_TESTS} are visible to solvers. The rest are hidden: solvers only see pass or fail.</p>
        {tests.map((t, i) => (
          <div key={i} className="flex items-start gap-3">
            <span className="w-20 pt-2 font-display font-medium">#{i + 1}<br /><span className="text-xs font-normal text-zinc-500">{i < VISIBLE_TESTS ? "visible" : "hidden"}</span></span>
            <label className="flex flex-1 flex-col text-sm">Input
              <textarea value={t.input} onChange={(e) => setTest(i, "input", e.target.value)} rows={3} spellCheck={false} className={field} />
            </label>
            <label className="flex flex-1 flex-col text-sm">Expected output
              <textarea value={t.expected} onChange={(e) => setTest(i, "expected", e.target.value)} rows={3} spellCheck={false} className={field} />
            </label>
            <button type="button" aria-label={`Remove test ${i + 1}`} onClick={() => setTests(tests.filter((_, j) => j !== i))} className="pt-6 text-fail-line">✕</button>
          </div>
        ))}
        {tests.length < TOTAL_TESTS && <button type="button" onClick={() => setTests([...tests, { input: "", expected: "" }])} className="self-start underline">+ Add test</button>}
      </fieldset>

      </fieldset>

      <div className="flex items-center gap-6 border-t-2 pt-6">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} className="size-4" />
          Published (everyone can see and solve it)
        </label>
        <Button className="ml-auto" onClick={save} busy={saving} disabled={filling}>{saving ? "Saving…" : "Save"}</Button>
        <span role="status" className="min-w-16 text-sm">{status}</span>
      </div>
    </main>
  );
}
