import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { MobileBackBar } from "@/components/nav/MobileBackBar";

export const Route = createFileRoute("/reset-password")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Reset password — Selah Guided Way" }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"request" | "set">("request");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "PASSWORD_RECOVERY") {
        setSent(false);
        setMode("set");
      }
    });
    // If user arrived already authed via recovery link (token in URL), Supabase fires PASSWORD_RECOVERY.
    // Otherwise stay in request mode.
    return () => sub.subscription.unsubscribe();
  }, []);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setBusy(false);
    if (error) toast.error(error.message);
    else {
      setSent(true);
      toast.success("Check your email for the reset link.");
    }
  }

  async function handleSet(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 6) { toast.error("Password must be at least 6 characters."); return; }
    if (password !== confirm) { toast.error("Passwords don't match."); return; }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) toast.error(error.message);
    else {
      toast.success("Password updated.");
      navigate({ to: "/" });
    }
  }

  if (mode === "request" && sent) {
    return (
      <div className="min-h-[100dvh] flex flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] animate-fade-in">
        <div className="mx-auto w-full max-w-sm">
          <MobileBackBar label="Back to sign in" fallbackTo="/auth" preferHistory={false} />
        </div>
        <div className="flex flex-1 items-center justify-center py-8">
          <div className="w-full max-w-sm space-y-5 text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-primary">Selah Guided Way</p>
            <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
            <p className="text-sm text-muted-foreground leading-relaxed">
              We sent a password reset link to <span className="text-foreground">{email}</span>. Open it on this device to set a new password.
            </p>
            <div className="flex flex-col items-center gap-1 pt-2">
              <button
                type="button"
                onClick={() => setSent(false)}
                className="inline-flex min-h-11 items-center px-3 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                Use a different email
              </button>
              <button
                type="button"
                onClick={() => navigate({ to: "/auth" })}
                className="inline-flex min-h-11 items-center px-3 text-xs font-medium text-primary hover:underline"
              >
                Back to sign in
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] animate-fade-in">
      <div className="mx-auto w-full max-w-sm">
        <MobileBackBar label="Back to sign in" fallbackTo="/auth" preferHistory={false} />
      </div>
      <div className="flex flex-1 items-center justify-center py-6">
        <div className="w-full max-w-sm space-y-7">
          <div className="text-center space-y-1.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-primary">Selah Guided Way</p>
            <h1 className="text-2xl font-semibold tracking-tight text-balance">
              {mode === "set" ? "Set a new password" : "Reset your password"}
            </h1>
            <p className="text-xs text-muted-foreground">
              {mode === "set"
                ? "Choose a new password for your account."
                : "We'll email you a link to set a new password."}
            </p>
          </div>

        {mode === "request" ? (
          <form onSubmit={handleRequest} className="space-y-3">
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full min-h-12 px-4 py-3 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-12 px-4 py-3 rounded-full bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
            >
              {busy ? "Sending…" : "Send reset link"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSet} className="space-y-3">
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="New password"
              className="w-full min-h-12 px-4 py-3 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <input
              type="password"
              required
              minLength={6}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Confirm new password"
              className="w-full min-h-12 px-4 py-3 rounded-full border border-border bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full min-h-12 px-4 py-3 rounded-full bg-primary text-primary-foreground text-sm font-medium disabled:opacity-50"
            >
              {busy ? "Saving…" : "Update password"}
            </button>
          </form>
        )}

        </div>
      </div>
    </div>
  );
}
