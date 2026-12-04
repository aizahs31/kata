import Link from "next/link";
import TopBar from "@/components/TopBar";
import Landing, { SectionTitle } from "@/components/Landing";
import QuestionRow from "@/components/QuestionRow";
import QuestionSearch from "@/components/QuestionSearch";
import { btn } from "@/components/Button";
import { createClient } from "@/lib/supabase/server";
import { connection } from "next/server";
import type { Question } from "@/lib/types";

// Without generated DB types, supabase-js types a to-one embed as an array; it is one row.
type Viewed = Pick<Question, "slug" | "title" | "difficulty" | "belt" | "belt_count">;

const ago = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const daysAgo = (iso: string) => ago.format(-Math.floor((Date.now() - Date.parse(iso)) / 86_400_000), "day");

export default async function Home() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user)
    return (
      <>
        <TopBar email={null} />
        <Landing />
      </>
    );

  const [{ data: questions }, { data: views }] = await Promise.all([
    supabase.from("questions").select("slug, title, difficulty, source, published, created_by, belt, belt_count").order("created_at", { ascending: false }).limit(200),
    // Embedded questions are null when RLS hides them (e.g. a draft that was unpublished since).
    supabase.from("question_views").select("viewed_at, questions(slug, title, difficulty, belt, belt_count)").order("viewed_at", { ascending: false }).limit(10),
  ]);
  const viewed = (views ?? []).flatMap((v) => (v.questions ? [{ ...(v.questions as unknown as Viewed), viewed_at: v.viewed_at as string }] : []));

  return (
    <>
      <TopBar email={user.email ?? null} />
      <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
        {viewed.length > 0 && (
          <section className="mb-14">
            <SectionTitle>Previously viewed</SectionTitle>
            <ul className="divide-y divide-zinc-300">
              {viewed.map((q) => (
                <QuestionRow key={q.slug} q={q} meta={<time dateTime={q.viewed_at} className="text-sm text-zinc-500">Viewed {daysAgo(q.viewed_at)}</time>} />
              ))}
            </ul>
          </section>
        )}
        <section>
          <SectionTitle action={<Link href="/new" className={btn("secondary", "sm")}>Create your own</Link>}>Questions</SectionTitle>
          <QuestionSearch />
          <ul className="divide-y divide-zinc-300">
            {questions?.map((q) => <QuestionRow key={q.slug} q={q} />)}
            {!questions?.length && <li className="py-5 text-zinc-500">No questions yet. Create the first one.</li>}
          </ul>
        </section>
      </main>
    </>
  );
}
