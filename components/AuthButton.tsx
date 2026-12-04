"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Button from "./Button";
import { createClient } from "@/lib/supabase/client";

export default function AuthButton({ email, big = false }: { email: string | null; big?: boolean }) {
  const router = useRouter();
  const supabase = createClient();
  const [signingIn, setSigningIn] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [userEmail, setUserEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  if (email)
    return (
      <span className="flex items-center gap-4 text-sm">
        {email}
        <button className="underline" onClick={async () => { await supabase.auth.signOut(); router.refresh(); }}>Sign out</button>
      </span>
    );

  async function submitEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    const res = mode === "signup"
      ? await supabase.auth.signUp({ email: userEmail.trim(), password })
      : await supabase.auth.signInWithPassword({ email: userEmail.trim(), password });
    if (res.error) {
      setMsg(res.error.message);
      setBusy(false);
      return;
    }
    if (mode === "signup" && !res.data.session) {
      setMsg("Check your email to confirm your account.");
      setBusy(false);
      return;
    }
    router.refresh();
  }

  return (
    <div className={`relative flex ${big ? "flex-col items-start gap-3" : "items-center gap-3"}`}>
      <div className="flex flex-wrap items-center gap-3">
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
        <button type="button" onClick={() => { setShowEmail(!showEmail); setMsg(""); }} className="text-sm font-medium underline underline-offset-4">
          {showEmail ? "Hide email" : "Use email"}
        </button>
      </div>

      {showEmail && (
        <form
          onSubmit={submitEmail}
          className={big ? "flex w-full max-w-sm flex-col gap-3 border-[3px] border-ink bg-white p-4" : "absolute top-full right-0 z-20 mt-2 flex w-72 flex-col gap-3 border-[3px] border-ink bg-white p-4 shadow-[4px_4px_0_0_var(--color-ink)]"}
        >
          <input
            type="email"
            required
            value={userEmail}
            onChange={(e) => setUserEmail(e.target.value)}
            placeholder="Email"
            className="border-[2px] border-ink px-3 py-1.5 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (min 6 chars)"
            className="border-[2px] border-ink px-3 py-1.5 text-sm"
          />
          <div className="flex items-center justify-between gap-2">
            <Button type="submit" size="sm" busy={busy}>
              {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Sign up"}
            </Button>
            <button
              type="button"
              onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMsg(""); }}
              className="text-xs underline"
            >
              {mode === "signin" ? "Create account" : "Have an account?"}
            </button>
          </div>
          {msg && <p role="status" className="text-xs text-fail-line">{msg}</p>}
        </form>
      )}
    </div>
  );
}
