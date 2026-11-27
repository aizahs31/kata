import type { Lang } from "./run";

export type Block = { prefix: string; starter: string; suffix: string };
export type TestCase = { input: string; expected: string };

export type Question = {
  id: string;
  slug: string;
  title: string;
  description_html: string;
  source: "leetcode" | "gfg" | "custom";
  source_url: string | null;
  difficulty: string | null;
  belt: string | null;
  belt_count: number;
  published?: boolean;
  // Published + verified questions are locked: nobody edits them from the app (supabase/verified.sql).
  verified?: boolean;
  block_code: Partial<Record<Lang, Block>>;
  tests: TestCase[];
};

// Solvers see the first 3 tests. The rest are hidden in the UI and their expected outputs never leave the DB.
export const VISIBLE_TESTS = 3;
// Every published question has exactly this many tests.
export const TOTAL_TESTS = 10;

export const isLocked = (q: Pick<Question, "published" | "verified">) => !!(q.published && q.verified);
