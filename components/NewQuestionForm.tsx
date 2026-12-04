"use client";

import { useState } from "react";
import Link from "next/link";
import { unstable_rethrow, useRouter } from "next/navigation";
import { createQuestion, findSimilarQuestions, saveQuestion, type SearchHit } from "@/app/actions";
import { fillWithAi } from "@/lib/fill";
import Button from "./Button";

export default function NewQuestionForm() {
  const router = useRouter();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState<"" | "fill" | "manual">("");
  const [failedSlug, setFailedSlug] = useState("");
  const [similar, setSimilar] = useState<SearchHit[]>([]);
  const [pendingMode, setPendingMode] = useState<"fill" | "manual" | null>(null);

  // The editor only opens once the AI draft is saved, so nobody edits a half-filled question.
  async function runCreate(formData: FormData, skipDupCheck = false) {
    const mode = formData.get("fill") ? "fill" : "manual";
    setBusy(mode);
    setFailedSlug("");
    if (!skipDupCheck) {
      setStatus("Checking for existing similar questions…");
      const matches = await findSimilarQuestions(String(formData.get("title") ?? ""), String(formData.get("description") ?? ""));
      if (matches.length > 0) {
        setSimilar(matches);
        setPendingMode(mode);
        setStatus("");
        setBusy("");
        return;
      }
    }
    setSimilar([]);
    setPendingMode(null);
    setStatus("Creating…");
    try {
      const created = await createQuestion(formData);
      if (!created) return; // manual path: the action redirected
      const { draft, tests, error } = await fillWithAi(created.slug, setStatus);
      if (!draft || !tests) {
        setStatus(error ?? "AI fill failed.");
        setFailedSlug(created.slug);
        return;
      }
      setStatus("Saving the draft…");
      const saved = await saveQuestion(created.slug, { ...draft, published: false, tests });
      if (saved.error) {
        setStatus(saved.error);
        setFailedSlug(created.slug);
        return;
      }
      router.push(`/q/${created.slug}/edit`);
    } catch (e) {
      unstable_rethrow(e); // redirect() from the manual path is a thrown navigation
      setStatus(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  }

  return (
    <form action={(fd) => runCreate(fd, false)} className="flex flex-col gap-4">
      <fieldset disabled={!!busy} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 font-medium">Title
          <input name="title" required maxLength={200} className="border-[3px] border-ink p-2 font-normal" />
        </label>
        <label className="flex flex-col gap-1 font-medium">Question (paste it as you remember it)
          <textarea name="description" rows={14} className="border-[3px] border-ink p-2 font-normal" />
        </label>
        {similar.length > 0 && (
          <div role="status" className="border-[3px] border-ink bg-panel p-4">
            <p className="mb-2 font-display font-bold">Similar question(s) already exist:</p>
            <ul className="mb-3 list-disc pl-5 text-sm">
              {similar.map((m) => (
                <li key={m.slug}>
                  <Link href={`/q/${m.slug}`} className="font-medium underline">{m.title}</Link>
                  {typeof m.similarity === "number" && ` (${Math.round(m.similarity * 100)}% match)`}
                </li>
              ))}
            </ul>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={(e) => {
                const form = e.currentTarget.form;
                if (!form) return;
                const fd = new FormData(form);
                if (pendingMode === "fill") fd.set("fill", "1");
                runCreate(fd, true);
              }}
            >
              Create anyway
            </Button>
          </div>
        )}
        <div className="flex gap-4">
          <Button name="fill" value="1" busy={busy === "fill"}>{busy === "fill" ? "Filling…" : "Create and fill with AI"}</Button>
          <Button variant="secondary" busy={busy === "manual"}>{busy === "manual" ? "Creating…" : "Create and write tests myself"}</Button>
        </div>
      </fieldset>
      <p role="status" className="text-sm">{status}</p>
      {failedSlug && <Link href={`/q/${failedSlug}/edit`} className="underline">Open the editor without AI</Link>}
      <p className="text-sm text-zinc-600">AI fill turns a vague question into a full one: statement, constraints, block code for Python, C++ and Java, and 10 tests (3 visible, 7 hidden). The editor opens when it is done.</p>
    </form>
  );
}
