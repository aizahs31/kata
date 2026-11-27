import { Suspense } from "react";
import TopBar from "@/components/TopBar";
import NewQuestionForm from "@/components/NewQuestionForm";
import { createClient } from "@/lib/supabase/server";

async function NewQuestionContent() {
  const { data: { user } } = await (await createClient()).auth.getUser();
  return (
    <>
      <TopBar email={user?.email ?? null} />
      <main className="mx-auto w-full max-w-3xl px-6 py-10">
        <h1 className="mb-6 font-display text-2xl font-bold">Create a question</h1>
        {!user ? <p>Sign in first.</p> : (
          <NewQuestionForm />
        )}
      </main>
    </>
  );
}

export default function NewQuestion() {
  return (
    <Suspense fallback={<p className="p-8">Loading…</p>}>
      <NewQuestionContent />
    </Suspense>
  );
}
