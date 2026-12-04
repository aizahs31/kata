"use client";

import { useState } from "react";
import { searchQuestions, type SearchHit } from "@/app/actions";
import Button from "./Button";
import QuestionRow from "./QuestionRow";

export default function QuestionSearch() {
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<SearchHit[] | null>(null);
  const [mode, setMode] = useState<"semantic" | "keyword" | "empty">("empty");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      setHits(null);
      setMode("empty");
      setError("");
      return;
    }
    setBusy(true);
    setError("");
    const res = await searchQuestions(q);
    setHits(res.results);
    setMode(res.mode);
    setError(res.error ?? "");
    setBusy(false);
  }

  function clear() {
    setQuery("");
    setHits(null);
    setMode("empty");
    setError("");
  }

  return (
    <div className="mb-10">
      <form onSubmit={onSearch} className="flex flex-wrap gap-3">
        <label htmlFor="question-search" className="sr-only">Search questions</label>
        <input
          id="question-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by topic, algorithm, or vague description…"
          className="min-w-60 flex-1 border-[3px] border-ink bg-white px-4 py-2 text-[15px] focus:outline-3 focus:outline-offset-2 focus:outline-plum"
        />
        <Button type="submit" busy={busy} size="md">{busy ? "Searching…" : "Search"}</Button>
        {hits !== null && (
          <Button type="button" variant="secondary" size="md" onClick={clear}>Clear</Button>
        )}
      </form>

      {error && <p role="alert" className="mt-3 text-sm text-fail-line">{error}</p>}

      {hits !== null && (
        <div className="mt-6 border-[3px] border-ink bg-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-display text-sm font-bold uppercase tracking-wider text-zinc-600">
              {hits.length ? `${hits.length} ${mode === "semantic" ? "semantic" : "keyword"} match${hits.length === 1 ? "" : "es"}` : "No matches found"}
            </h3>
          </div>
          {hits.length > 0 && (
            <ul className="divide-y divide-zinc-300">
              {hits.map((q) => (
                <QuestionRow
                  key={q.slug}
                  q={q}
                  meta={typeof q.similarity === "number" ? (
                    <span className="border border-plum/40 bg-lavender-light px-2 py-0.5 text-xs font-medium text-plum">
                      {Math.round(q.similarity * 100)}% match
                    </span>
                  ) : undefined}
                />
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
