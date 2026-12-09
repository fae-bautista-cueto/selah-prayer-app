import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/hooks/use-auth";
import { GUEST_KEY } from "@/components/onboarding/OnboardingLayout";
import { toast } from "sonner";
import { HOME_ROUTE, SIGN_IN_ROUTE, authErrorMessage, markSignedInState } from "@/lib/auth-flow";

export const Route = createFileRoute("/onboarding/account")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);

  useEffect(() => {
    if (loading || !user) return;
    markSignedInState();
    navigate({ to: HOME_ROUTE, replace: true });
  }, [user, loading, navigate]);

  async function persistName(userId: string) {
    if (!name.trim()) return;
    await supabase.from("profiles").update({ display_name: name.trim() }).eq("id", userId);
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    // Explicit sign-up only — never silently create an account from a failed sign-in.
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: {
        emailRedirectTo: window.location.origin + "/onboarding/tour",
        data: name.trim() ? { display_name: name.trim() } : undefined,
      },
    });
    setBusy(false);
    if (error) { toast.error(authErrorMessage(error.message)); return; }

    // With email confirmation on, signUp returns no session: don't pretend we're in.
    if (!data.session) { setCheckEmail(true); return; }

    if (data.user?.id) await persistName(data.user.id);
    markSignedInState();
    navigate({ to: "/onboarding/tour", replace: true });
  }

  async function handleGoogle() {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin + "/onboarding/tour",
    });
    if (result.error) { setBusy(false); toast.error("Couldn't sign in with Google."); }
  }

  function continueAsGuest() {
    if (typeof window !== "undefined") localStorage.setItem(GUEST_KEY, "true");
    navigate({ to: "/truth" });
  }

  if (checkEmail) {
    return (
      <div className="min-h-[100dvh] flex flex-col justify-center px-5 py-8 md:px-8 max-w-md mx-auto w-full animate-fade-in">
        <div className="space-y-3 text-center">
          <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Selah</p>
          <h1 className="text-3xl font-semibold tracking-tight">Check your email.</h1>
          <p className="text-sm text-muted-foreground">
            We sent a confirmation link to <span className="text-foreground">{email}</span>. Open it to finish
            creating your account, then you'll land right back here.
          </p>
          <Link to={SIGN_IN_ROUTE} className="inline-block pt-2 text-sm underline underline-offset-4">
            Already confirmed? Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-5 py-8 md:px-8 md:py-12 max-w-md mx-auto w-full animate-fade-in">
      <div className="flex-1 flex flex-col justify-center space-y-6">
        <div className="space-y-2">
          <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground">Selah</p>
          <h1 className="text-3xl md:text-4xl font-semibold tracking-tight text-balance">
            Create your free account.
          </h1>
          <p className="text-muted-foreground text-sm">
            Keep your verses, prayers, and reflections in one quiet place.
          </p>
        </div>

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

        <div className="space-y-2 text-center pt-1">
          <Link to={SIGN_IN_ROUTE} className="block text-xs text-muted-foreground hover:text-foreground">
            Already have an account? Sign in
          </Link>
          <button
            type="button"
            onClick={continueAsGuest}
            className="block mx-auto text-xs text-muted-foreground hover:text-foreground"
          >
            Continue browsing as guest
          </button>
        </div>
      </div>
    </div>
  );
}
