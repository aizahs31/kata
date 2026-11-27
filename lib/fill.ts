import { aiFill, type AiDraft } from "@/app/actions";
import { runProgram } from "@/lib/run";
import type { TestCase } from "@/lib/types";

// AI writes the question and test inputs; expected outputs come from running its reference solution here.
export async function fillWithAi(slug: string, onStatus: (s: string) => void): Promise<{ draft?: AiDraft; tests?: TestCase[]; failed?: number; error?: string }> {
  onStatus("AI is writing the question…");
  const { draft, error } = await aiFill(slug);
  if (!draft) return { error: error ?? "AI fill failed." };
  onStatus("Running the reference solution to get expected outputs…");
  const results = await runProgram("python", draft.reference_python, draft.test_inputs);
  const tests = draft.test_inputs.map((input, i) => ({ input, expected: results[i].status === "ok" ? results[i].stdout : "" }));
  return { draft, tests, failed: results.filter((r) => r.status !== "ok").length };
}
