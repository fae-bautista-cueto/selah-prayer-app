import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { GUEST_KEY, ONBOARDED_KEY, OnboardingLayout } from "@/components/onboarding/OnboardingLayout";
import { toast } from "sonner";

export const Route = createFileRoute("/onboarding/account")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function persistName(userId: string) {
    if (!name.trim()) return;
    await supabase.from("profiles").update({ display_name: name.trim() }).eq("id", userId);
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const signIn = await supabase.auth.signInWithPassword({ email, password });
    let err = signIn.error;
    let userId = signIn.data.user?.id;
    if (err && err.message.toLowerCase().includes("invalid")) {
      const up = await supabase.auth.signUp({
        email, password,
        options: {
          emailRedirectTo: window.location.origin + "/onboarding/ready",
          data: name.trim() ? { display_name: name.trim() } : undefined,
        },
      });
      err = up.error;
      userId = up.data.user?.id;
    }
    setBusy(false);
    if (err) { toast.error(err.message); return; }
    if (userId) await persistName(userId);
    localStorage.setItem(ONBOARDED_KEY, "true");
    localStorage.removeItem(GUEST_KEY);
    navigate({ to: "/onboarding/notifications" });
  }

  async function handleGoogle() {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin + "/onboarding/notifications",
    });
    if (result.error) { setBusy(false); toast.error("Couldn't sign in with Google."); }
  }

  function handleGuest() {
    localStorage.setItem(GUEST_KEY, "true");
    localStorage.setItem(ONBOARDED_KEY, "true");
    navigate({ to: "/onboarding/notifications" });
  }

  return (
    <OnboardingLayout
      step={6}
      title="Save your journey."
      subtitle="Create a free account to keep everything you find here."
      hideSkip
    >
      <button
        onClick={handleGoogle}
        disabled={busy}
        className="w-full rounded-full border border-border bg-card px-4 py-3 text-sm hover:bg-accent disabled:opacity-50"
      >
        Continue with Google
      </button>

      <div className="flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-xs text-muted-foreground">or</span>
        <div className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={handleSignup} className="space-y-3">
        <input
          type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={60}
          placeholder="Your name (so we can greet you)"
          className="w-full rounded-full border border-border bg-card px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <input
          type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="w-full rounded-full border border-border bg-card px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <input
          type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
          placeholder="Password (min. 6 characters)"
          className="w-full rounded-full border border-border bg-card px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          type="submit" disabled={busy}
          className="w-full rounded-full bg-gradient-cta px-4 py-3 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
        >
          {busy ? "…" : "Create account"}
        </button>
      </form>

      <button
        type="button" onClick={handleGuest}
        className="block mx-auto text-xs text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
      >
        Continue without saving for now
      </button>
    </OnboardingLayout>
  );
}
