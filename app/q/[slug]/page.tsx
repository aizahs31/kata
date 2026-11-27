import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Solver from "@/components/Solver";
import TopBar from "@/components/TopBar";
import { createClient } from "@/lib/supabase/server";
import { isLocked, type Question } from "@/lib/types";

async function QuestionContent({ params }: { params: PageProps<"/q/[slug]">["params"] }) {
  await connection();
  const { slug } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return <><TopBar email={null} /><p className="p-11 text-lg">Sign in with Google to solve this question.</p></>;
  const { data } = await supabase.from("questions").select("*").eq("slug", slug).maybeSingle();
  if (!data) notFound();
  return <Solver question={data as Question} canEdit={data.created_by === user.id && !isLocked(data)} />;
}

export default function QuestionPage({ params }: PageProps<"/q/[slug]">) {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <QuestionContent params={params} />
    </Suspense>
  );
}
