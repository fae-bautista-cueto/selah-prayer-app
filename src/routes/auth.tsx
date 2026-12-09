import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";
import { HOME_ROUTE, authErrorMessage, markSignedInState } from "@/lib/auth-flow";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in to Selah" },
      { name: "description", content: "Sign in or create a free Selah account to keep your verses, prayers, and reflections." },
      { property: "og:title", content: "Sign in to Selah" },
      { property: "og:description", content: "Sign in or create a free Selah account." },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "magic";

function AuthPage() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState<null | "confirm" | "magic">(null);

  // One landing rule: any session (new signup, first login, returning login) → HOME_ROUTE.
  useEffect(() => {
    if (loading || !user) return;
    markSignedInState();
    navigate({ to: HOME_ROUTE, replace: true });
  }, [user, loading, navigate]);

  async function handleMagic(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) toast.error(authErrorMessage(error.message));
    else setCheckEmail("magic");
  }

  async function handleSignIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    // No silent account creation — a wrong password stays a wrong password.
    if (error) toast.error(authErrorMessage(error.message));
    // Success: the effect above handles the single landing rule.
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) {
      toast.error(authErrorMessage(error.message));
      if (error.message.toLowerCase().includes("registered")) setMode("signin");
      return;
    }
    // With email confirmation on, signUp returns no session — the person is NOT signed in yet.
    if (!data.session) setCheckEmail("confirm");
  }

  async function handleGoogle() {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (result.error) {
      setBusy(false);
      toast.error("Couldn't sign in with Google.");
    }
  }

  if (checkEmail) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center px-5 py-12 animate-fade-in">
        <div className="w-full max-w-sm space-y-5 text-center">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Selah</p>
          <h1 className="text-xl font-light">Check your email</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {checkEmail === "confirm"
              ? <>We sent a confirmation link to <span className="text-foreground">{email}</span>. Open it to finish creating your account — you'll be signed in and taken straight into Selah.</>
              : <>We sent a sign-in link to <span className="text-foreground">{email}</span>. Open it on this device to continue.</>}
          </p>
          <button
            type="button"
            onClick={() => setCheckEmail(null)}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            Use a different email
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-5 py-12 animate-fade-in">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center space-y-1">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Selah</p>
          <h1 className="text-xl font-light">
            {mode === "signup" ? "Create your free account" : "Welcome back"}
          </h1>
        </div>

        <button
          onClick={handleGoogle}
          disabled={busy}
          className="w-full px-4 py-2.5 rounded-full border border-border bg-card text-sm hover:bg-accent disabled:opacity-50"
        >
          Continue with Google
        </button>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">or</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        {mode === "magic" ? (
          <form onSubmit={handleMagic} className="space-y-3">
            <input
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-2.5 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button type="submit" disabled={busy}
              className="w-full px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-50">
              {busy ? "Sending…" : "Send magic link"}
            </button>
          </form>
        ) : (
          <form onSubmit={mode === "signup" ? handleSignUp : handleSignIn} className="space-y-3">
            <input
              type="email" required value={email} onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              className="w-full px-4 py-2.5 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <input
              type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "Create a password (min. 6 characters)" : "Password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"}
              className="w-full px-4 py-2.5 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button type="submit" disabled={busy}
              className="w-full px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-50">
              {busy ? "…" : mode === "signup" ? "Create account" : "Sign in"}
            </button>
            {mode === "signin" && (
              <Link to="/reset-password" className="block text-center text-xs text-muted-foreground hover:text-foreground">
                Forgot password?
              </Link>
            )}
          </form>
        )}

        <div className="space-y-2 text-center">
          <button
            type="button"
            onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
            className="block mx-auto text-xs text-muted-foreground hover:text-foreground"
          >
            {mode === "signup" ? "Already have an account? Sign in" : "New to Selah? Create a free account"}
          </button>
          <button
            type="button"
            onClick={() => setMode(mode === "magic" ? "signin" : "magic")}
            className="block mx-auto text-xs text-muted-foreground hover:text-foreground"
          >
            {mode === "magic" ? "Use email & password instead" : "Email me a magic link instead"}
          </button>
          <p className="pt-2 text-xs text-muted-foreground">
            Or continue browsing:{" "}
            <Link to="/truth" className="text-foreground hover:underline underline-offset-4">
              Truth
            </Link>{" "}
            ·{" "}
            <Link to="/discover" className="text-foreground hover:underline underline-offset-4">
              Discover
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
