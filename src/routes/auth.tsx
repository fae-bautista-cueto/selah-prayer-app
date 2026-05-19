import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [{ title: "Continue to your space — Selah" }] }),
  component: AuthPage,
});

const PENDING_KEY = "selah:pending-input";

function AuthPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [mode, setMode] = useState<"magic" | "password">("magic");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) {
      const pending = sessionStorage.getItem(PENDING_KEY);
      if (pending) {
        sessionStorage.removeItem(PENDING_KEY);
        navigate({ to: "/" });
      } else {
        navigate({ to: "/" });
      }
    }
  }, [user, navigate]);

  async function handleMagic(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else toast.success("Check your email for the link.");
  }

  async function handlePassword(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const signIn = await supabase.auth.signInWithPassword({ email, password });
    let err = signIn.error;
    if (err && err.message.toLowerCase().includes("invalid")) {
      const up = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin },
      });
      err = up.error;
    }
    setBusy(false);
    if (err) toast.error(err.message);
  }

  async function handleGoogle() {
    setBusy(true);
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (result.error) {
      setBusy(false);
      toast.error("Couldn't sign in with Google.");
    }
  }

  return (
    <div className="min-h-[100dvh] flex items-center justify-center px-5 py-12 animate-fade-in">
      <div className="w-full max-w-sm space-y-8">
        <div className="text-center space-y-1">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Selah</p>
          <h1 className="text-xl font-light">Continue to your space</h1>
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
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-2.5 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-50"
            >
              Send magic link
            </button>
          </form>
        ) : (
          <form onSubmit={handlePassword} className="space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-4 py-2.5 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password"
              className="w-full px-4 py-2.5 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full px-4 py-2.5 rounded-full bg-primary text-primary-foreground text-sm disabled:opacity-50"
            >
              Continue
            </button>
            <Link
              to="/reset-password"
              className="block text-center text-xs text-muted-foreground hover:text-foreground"
            >
              Forgot password?
            </Link>
          </form>
        )}

        <button
          type="button"
          onClick={() => setMode(mode === "magic" ? "password" : "magic")}
          className="block mx-auto text-xs text-muted-foreground hover:text-foreground"
        >
          {mode === "magic" ? "Use email & password instead" : "Use a magic link instead"}
        </button>
      </div>
    </div>
  );
}
