"use client";

import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AuthButton({ email }: { email: string | null }) {
  const router = useRouter();
  const supabase = createClient();

  if (email)
    return (
      <span className="flex items-center gap-4 text-sm">
        {email}
        <button className="underline" onClick={async () => { await supabase.auth.signOut(); router.refresh(); }}>Sign out</button>
      </span>
    );

  return (
    <button
      className="border-[3px] border-ink bg-plum px-5 py-1.5 font-display font-bold text-white"
      onClick={() => supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(location.pathname)}` },
      })}
    >
      Sign in with Google
    </button>
  );
}
