import Link from "next/link";
import { BeltChip, BeltStrip } from "./Belt";
import { btn } from "./Button";
import type { Question } from "@/lib/types";

type Row = Pick<Question, "slug" | "title" | "difficulty" | "belt" | "belt_count"> & { published?: boolean; source?: string };

const chip = "inline-block border border-zinc-300 px-2 py-0.5 text-xs font-medium uppercase tracking-wide text-zinc-600";

export default function QuestionRow({ q, meta }: { q: Row; meta?: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-3 py-5">
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-4">
          <Link href={`/q/${q.slug}`} className="font-display text-[17px] font-bold underline-offset-4 hover:underline">{q.title}</Link>
          {q.belt && <BeltStrip belt={q.belt} />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {q.difficulty && <span className={chip}>{q.difficulty}</span>}
          {q.belt && <BeltChip belt={q.belt} count={q.belt_count} />}
          {q.source && q.source !== "custom" && <span className={chip}>{q.source === "gfg" ? "GfG" : "LeetCode"}</span>}
          {q.published === false && <span className={`${chip} border-dashed`}>Draft</span>}
          {meta}
        </div>
      </div>
      <Link
        href={`/q/${q.slug}`}
        aria-label={`Solve ${q.title}`}
        className={btn()}
      >
        Solve
      </Link>
    </li>
  );
}
