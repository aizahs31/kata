import Link from "next/link";
import TopBar from "@/components/TopBar";
import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";
import { beltLabel, type Question } from "@/lib/types";

// Without generated DB types, supabase-js types a to-one embed as an array; it is one row.
type Viewed = Pick<Question, "slug" | "title" | "difficulty" | "belt" | "belt_count">;

export default async function Home() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: questions } = user
    ? await supabase.from("questions").select("slug, title, difficulty, source, published, created_by, belt, belt_count").order("created_at", { ascending: false }).limit(200)
    : { data: [] };
  // Embedded questions are null when RLS hides them (e.g. a draft that was unpublished since).
  const { data: views } = user
    ? await supabase.from("question_views").select("viewed_at, questions(slug, title, difficulty, belt, belt_count)").order("viewed_at", { ascending: false }).limit(10)
    : { data: [] };
  const viewed = (views ?? []).flatMap((v) => (v.questions ? [{ ...(v.questions as unknown as Viewed), viewed_at: v.viewed_at as string }] : []));

  return (
    <>
      <TopBar email={user?.email ?? null} />
      <main className="mx-auto w-full max-w-3xl px-6 py-10">
        {!user ? (
          <p className="text-lg">Sign in with Google to see and create questions.</p>
        ) : (
          <>
            <div className="mb-6 flex items-center justify-between">
              <h1 className="font-display text-2xl font-bold">Questions</h1>
              <Link href="/new" className="border-[3px] border-ink bg-plum px-5 py-1.5 font-display font-bold text-white">Create your own</Link>
            </div>
            {viewed.length > 0 && (
              <section className="mb-10">
                <h2 className="mb-3 font-display text-lg font-bold">Previously viewed</h2>
                <ul className="divide-y-2 border-y-2">
                  {viewed.map((q) => (
                    <li key={q.slug} className="flex items-center gap-4 py-3">
                      <Link href={`/q/${q.slug}`} className="font-medium underline-offset-4 hover:underline">{q.title}</Link>
                      <span className="text-sm text-zinc-500">{[q.difficulty, beltLabel(q)].filter(Boolean).join(" · ")}</span>
                      <time dateTime={q.viewed_at} className="ml-auto text-sm text-zinc-500">{new Date(q.viewed_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</time>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <ul className="divide-y-2 border-y-2">
              {questions?.map((q) => (
                <li key={q.slug} className="flex items-center gap-4 py-3">
                  <Link href={`/q/${q.slug}`} className="font-medium underline-offset-4 hover:underline">{q.title}</Link>
                  <span className="text-sm text-zinc-500">{[q.difficulty, beltLabel(q), q.source !== "custom" && q.source, !q.published && "draft"].filter(Boolean).join(" · ")}</span>
                </li>
              ))}
              {!questions?.length && <li className="py-3 text-zinc-500">No questions yet. Create the first one.</li>}
            </ul>
          </>
        )}
      </main>
    </>
  );
}
