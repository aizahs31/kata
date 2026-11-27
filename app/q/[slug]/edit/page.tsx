import { Suspense } from "react";
import { notFound } from "next/navigation";
import TopBar from "@/components/TopBar";
import QuestionEditor from "@/components/QuestionEditor";
import { createClient } from "@/lib/supabase/server";
import type { Question, TestCase } from "@/lib/types";

async function EditContent({ params }: { params: PageProps<"/q/[slug]/edit">["params"] }) {
  const { slug } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data } = user ? await supabase.from("questions").select("*").eq("slug", slug).maybeSingle() : { data: null };
  if (!user || !data || data.created_by !== user.id) notFound();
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
