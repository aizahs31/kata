"use server";

import DOMPurify from "isomorphic-dompurify";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { TOTAL_TESTS, VISIBLE_TESTS, type Block, type TestCase } from "@/lib/types";
import { askAI } from "@/lib/ai";
import { noSpoiler } from "@/lib/spoiler";

const LANGS = ["python", "cpp", "java"] as const;
const MAX_TEXT = 100_000;

const DAILY_LIMIT = { fill: 10, check: 40 } as const;

async function spendAi(supabase: Awaited<ReturnType<typeof createClient>>, kind: keyof typeof DAILY_LIMIT) {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const { count } = await supabase.from("ai_usage").select("id", { count: "exact", head: true }).eq("kind", kind).gte("created_at", since);
  if ((count ?? 0) >= DAILY_LIMIT[kind]) throw new Error(`Daily AI limit reached (${DAILY_LIMIT[kind]} per day). Try again tomorrow.`);
  const { error } = await supabase.from("ai_usage").insert({ kind });
  if (error) throw new Error(error.message);
}

async function requireUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Sign in first.");
  return supabase;
}

function str(v: unknown, max = MAX_TEXT): string {
  if (typeof v !== "string") return "";
  return v.slice(0, max);
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function slugify(title: string) {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "question";
  return `${base}-${Math.random().toString(36).slice(2, 6)}`;
}

export async function createQuestion(formData: FormData) {
  const supabase = await requireUser();
  const title = str(formData.get("title"), 200).trim();
  if (!title) throw new Error("Title is required.");
  const text = str(formData.get("description"));
  const description_html = text.split(/\n\s*\n/).map((p) => `<p>${escapeHtml(p.trim()).replace(/\n/g, "<br>")}</p>`).join("\n");
  const slug = slugify(title);
  const { error } = await supabase.from("questions").insert({ slug, title, description_html });
  if (error) throw new Error(error.message);
  // AI fill runs on /new before the editor opens, so it needs the slug back.
  if (formData.get("fill")) return { slug };
  redirect(`/q/${slug}/edit`);
}

export async function saveQuestion(slug: string, input: {
  title: unknown; description_html: unknown; difficulty: unknown; published: unknown; tests: unknown; block_code: unknown;
}) {
  const supabase = await requireUser();
  const title = str(input.title, 200).trim();
  if (!title) return { error: "Title is required." };

  const tests: TestCase[] = (Array.isArray(input.tests) ? input.tests : [])
    .slice(0, TOTAL_TESTS)
    .map((t) => ({ input: str(t?.input), expected: str(t?.expected) }));

  if (input.published === true && (tests.length !== TOTAL_TESTS || tests.some((t) => !t.expected.trim())))
    return { error: `A published question needs exactly ${TOTAL_TESTS} tests, each with an expected output. Untick Published to save a draft.` };

  const raw = (input.block_code ?? {}) as Record<string, Partial<Block> | undefined>;
  const block_code: Record<string, Block> = {};
  for (const l of LANGS) {
    const b = raw[l];
    if (b && (b.prefix || b.starter || b.suffix)) block_code[l] = { prefix: str(b.prefix), starter: str(b.starter), suffix: str(b.suffix) };
  }

  // RLS only lets the creator update; zero rows back means not yours (or gone).
  const { data, error } = await supabase
    .from("questions")
    .update({
      title,
      description_html: DOMPurify.sanitize(str(input.description_html)),
      difficulty: str(input.difficulty, 20) || null,
      published: input.published === true,
      tests: tests.slice(0, VISIBLE_TESTS),
      block_code,
    })
    .eq("slug", slug)
    .select("id");
  if (error) return { error: error.message };
  if (!data?.length) return { error: "You can only edit questions you created, and only until they are published and verified." };
  const hidden = await supabase.from("hidden_tests").upsert({ question_id: data[0].id, tests: tests.slice(VISIBLE_TESTS) });
  if (hidden.error) return { error: hidden.error.message };
  revalidatePath(`/q/${slug}`);
  return { error: null };
}

const blockSchema = {
  type: "OBJECT",
  properties: { prefix: { type: "STRING" }, starter: { type: "STRING" }, suffix: { type: "STRING" } },
  required: ["prefix", "starter", "suffix"],
};

export type AiDraft = {
  title: string;
  difficulty: string;
  description_html: string;
  block_code: Record<"python" | "cpp" | "java", Block>;
  reference_python: string;
  test_inputs: string[];
};

// Turns a vague, half-remembered question into a full dojo-style question.
// Expected outputs are not asked from the AI: the client runs reference_python to get them.
export async function aiFill(slug: string): Promise<{ draft?: AiDraft; error?: string }> {
  try {
    const supabase = await requireUser();
    const { data: q } = await supabase.from("questions").select("title, description_html, created_by").eq("slug", slug).maybeSingle();
    const { data: { user } } = await supabase.auth.getUser();
    if (!q || q.created_by !== user?.id) return { error: "You can only fill questions you created." };
    await spendAi(supabase, "fill");
    const draft = await askAI<AiDraft>(`You write coding questions for a practice platform like a college "coding dojo".
The user only vaguely remembers this question. Work out the most likely intended problem (prefer the well-known LeetCode / GeeksforGeeks version if it matches) and write it in full.

Title: ${q.title}
What the user remembers (HTML or text):
"""
${q.description_html.slice(0, 8000)}
"""

Rules:
- Programs read ALL input from stdin and print the answer to stdout. No function-call-only problems.
- description_html: clean HTML only using <p>, <code>, <ul>, <ol>, <li>, <h3>, <pre>, <strong>. Sections: statement, <h3>Input Format</h3>, <h3>Output Format</h3>, <h3>Constraints</h3>, <h3>Examples</h3> with 2 examples. Each example is exactly: <p><strong>Input</strong></p><pre>stdin</pre><p><strong>Output</strong></p><pre>stdout</pre><p><strong>Explanation:</strong> one or two sentences</p>. Input and output each get their own <pre>; the explanation is never inside a <pre>.
- difficulty: Easy, Medium or Hard.
- block_code for python, cpp, java. prefix = locked top (imports and reading input; for java "import java.util.*;\n\npublic class Main {\n"). starter = editable function stub with the right signature, a "Type the solution here" comment and a default return. suffix = locked bottom that calls the function and prints the result in the exact output format (for java it includes main and the closing brace of class Main; java class must be named Main). prefix must end with a newline; suffix must start with a newline. prefix + starter + suffix must compile.
- reference_python: a complete, correct, efficient Python 3 program (reads stdin, prints output) that solves the problem.
- test_inputs: exactly 10 stdin inputs. The first 3 are small, readable examples (the first 2 match the description's examples). The other 7 cover edge cases (minimum sizes, duplicates, negatives, all equal, etc.) and 1-2 larger inputs within constraints but under 20 KB each.`, {
      type: "OBJECT",
      properties: {
        title: { type: "STRING" },
        difficulty: { type: "STRING" },
        description_html: { type: "STRING" },
        block_code: { type: "OBJECT", properties: { python: blockSchema, cpp: blockSchema, java: blockSchema }, required: ["python", "cpp", "java"] },
        reference_python: { type: "STRING" },
        test_inputs: { type: "ARRAY", items: { type: "STRING" } },
      },
      required: ["title", "difficulty", "description_html", "block_code", "reference_python", "test_inputs"],
    });
    draft.description_html = DOMPurify.sanitize(draft.description_html);
    return { draft };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

export type CheckResult = {
  time_complexity: string;
  space_complexity: string;
  approach: string;
  optimal_time_complexity: string;
  optimal_space_complexity: string;
  is_optimal: boolean;
  score: number;
  evaluation: string;
  logic_issues: string[];
};

// AI review of the solver's code: complexity, approach, and whether it fits the constraints.
export async function checkCode(slug: string, lang: string, code: string, passed: number, total: number): Promise<{ result?: CheckResult; error?: string }> {
  try {
    const supabase = await requireUser();
    const { data: q } = await supabase.from("questions").select("title, description_html").eq("slug", slug).maybeSingle();
    if (!q) return { error: "Question not found." };
    await spendAi(supabase, "check");
    const result = await askAI<CheckResult>(`You are a strict but kind coding interviewer reviewing a student's solution.

Question: ${q.title}
"""
${q.description_html.slice(0, 8000)}
"""

Tests passed: ${Math.trunc(passed)}/${Math.trunc(total)}.

Student's ${str(lang, 10)} code (the input/output wrapper is fixed block code; judge the solution logic):
"""
${str(code, 20000)}
"""

Return:
- time_complexity and space_complexity of the student's code in Big-O, with variables named as in the question (e.g. "O(n log n)").
- approach: 1-2 sentences naming the technique the student used (e.g. "Two pointers after sorting").
- optimal_time_complexity / optimal_space_complexity: best known for this problem.
- is_optimal: true only if the student's time complexity matches the optimal one.
- score: 0-10 overall grade, weighing correctness (tests passed), complexity and code quality.
- evaluation: 1-2 sentences explaining the score.
- logic_issues: concrete bugs or missed edge cases (empty list if none). Do not invent issues. Only state that something is wrong and on which kind of input (e.g. "Wrong output when the array is empty"). Never say why, how to fix it, or what to try instead.

Never give away the answer. This is practice: the student must solve it alone.
- Never write code, pseudocode, formulas or variable assignments, in any field.
- Never name the optimal algorithm or data structure unless the student already uses it.
- Never give hints, nudges, tips, questions or suggestions, in any field.
- Never describe a fix or any part of the solution.`, {
      type: "OBJECT",
      properties: {
        time_complexity: { type: "STRING" },
        space_complexity: { type: "STRING" },
        approach: { type: "STRING" },
        optimal_time_complexity: { type: "STRING" },
        optimal_space_complexity: { type: "STRING" },
        is_optimal: { type: "BOOLEAN" },
        score: { type: "INTEGER" },
        evaluation: { type: "STRING" },
        logic_issues: { type: "ARRAY", items: { type: "STRING" } },
      },
      required: ["time_complexity", "space_complexity", "approach", "optimal_time_complexity", "optimal_space_complexity", "is_optimal", "score", "evaluation", "logic_issues"],
    });
    // Belt and braces: the prompt forbids code, this drops any that slips through.
    return { result: { ...result, score: Math.max(0, Math.min(10, Math.round(result.score))), evaluation: noSpoiler(result.evaluation), approach: noSpoiler(result.approach), logic_issues: result.logic_issues.slice(0, 5).map(noSpoiler) } };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}
