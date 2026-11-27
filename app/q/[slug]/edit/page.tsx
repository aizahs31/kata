import { Suspense } from "react";
import { notFound } from "next/navigation";
import TopBar from "@/components/TopBar";
import QuestionEditor from "@/components/QuestionEditor";
import { createClient } from "@/lib/supabase/server";
import { isLocked, type Question, type TestCase } from "@/lib/types";

async function EditContent({ params }: { params: PageProps<"/q/[slug]/edit">["params"] }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = user ? await supabase.from("questions").select("*").eq("slug", slug).maybeSingle() : { data: null };
  if (!user || !data || data.created_by !== user.id) notFound();
  if (isLocked(data))
    return (
      <>
        <TopBar email={user.email ?? null} />
        <main className="mx-auto w-full max-w-2xl px-6 py-16">
          <h1 className="mb-3 font-display text-2xl font-bold">This question is locked</h1>
          <p className="text-zinc-600">It is published and verified, so it can no longer be edited.</p>
        </main>
      </>
    );
  const { data: hidden } = await supabase.from("hidden_tests").select("tests").eq("question_id", data.id).maybeSingle();
  const question = { ...(data as Question & { published: boolean }), tests: [...data.tests, ...((hidden?.tests ?? []) as TestCase[])] };
  return (
    <>
      <TopBar email={user.email ?? null} />
      <QuestionEditor question={question} />
    </>
  );
}

export default function EditPage({ params }: PageProps<"/q/[slug]/edit">) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <EditContent params={params} />
    </Suspense>
  );
}
