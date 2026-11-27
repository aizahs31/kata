"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "./Button";
import { createClient } from "@/lib/supabase/client";

export default function AuthButton({ email, big = false }: { email: string | null; big?: boolean }) {
  const router = useRouter();
  const supabase = createClient();
  const [signingIn, setSigningIn] = useState(false);

  if (email)
    return (
      <span className="flex items-center gap-4 text-sm">
        {email}
        <button className="underline" onClick={async () => { await supabase.auth.signOut(); router.refresh(); }}>Sign out</button>
      </span>
    );

  return (
    <Button
      size={big ? "lg" : "sm"}
      busy={signingIn}
      onClick={async () => {
        setSigningIn(true);
        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(location.pathname)}` },
        });
        if (error) setSigningIn(false); // on success the page navigates to Google
      }}
    >
      {signingIn ? "Opening Google…" : "Sign in with Google"}
    </Button>
  );
}
