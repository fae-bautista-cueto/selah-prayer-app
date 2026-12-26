import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Info } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { getFirebaseAuth } from "@/integrations/firebase/client";
import {
  cleanOAuthUrlParams,
  completeOAuthPopupIfNeeded,
  consumeFirebaseRedirectResult,
  parseOAuthCallbackFromUrl,
  signInWithGoogle,
  syncFirebaseGoogleUserProfile,
  syncGoogleUserProfile,
} from "@/lib/google-auth";
import { useAuth } from "@/hooks/use-auth";
import { GUEST_KEY } from "@/components/onboarding/OnboardingLayout";
import { toast } from "sonner";
import {
  HOME_ROUTE,
  NEW_USER_ONBOARDING_ROUTE,
  SIGN_IN_ROUTE,
  authErrorMessage,
  markSignedInState,
} from "@/lib/auth-flow";
import { MobileBackBar } from "@/components/nav/MobileBackBar";

export const Route = createFileRoute("/onboarding/account")({
  staticData: { sitemap: false },
  component: Page,
});

type AuthNotice = { tone: "error" | "info"; text: string } | null;

function Page() {
  const navigate = useNavigate();
  const { user, session, loading, authError } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [checkEmail, setCheckEmail] = useState(false);
  const [authNotice, setAuthNotice] = useState<AuthNotice>(null);
  const googleInFlightRef = useRef(false);
  const handledSignedInUserRef = useRef<string | null>(null);
  const shownAuthErrorRef = useRef<string | null>(null);

  // Handle popup completion, callback errors, and bfcache spinner reset on Back.
  useEffect(() => {
    void completeOAuthPopupIfNeeded();

    const parsed = parseOAuthCallbackFromUrl();
    if (parsed.errorCode) {
      if (parsed.errorCode === "access_denied") {
        setAuthNotice({
          tone: "info",
          text: "Google sign-in was cancelled. You can try again whenever you're ready.",
        });
      } else {
        const msg = parsed.errorMessage ?? authErrorMessage(parsed.errorCode);
        setAuthNotice({ tone: "error", text: msg });
        toast.error(msg);
      }
      cleanOAuthUrlParams();
    }

    const onPageShow = () => {
      googleInFlightRef.current = false;
      setGoogleBusy(false);
      setBusy(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  // Surface Firebase redirect sign-in errors in both banner and toast so nothing fails silently.
  useEffect(() => {
    if (!authError || shownAuthErrorRef.current === authError) return;
    shownAuthErrorRef.current = authError;
    setAuthNotice({ tone: "error", text: authError });
    toast.error(authError);
  }, [authError]);

  // Once a verified session exists (including after OAuth redirect return), sync profile
  // and route new users to onboarding tour or returning users straight into Selah.
  useEffect(() => {
    if (loading || !user || googleInFlightRef.current) return;
    if (handledSignedInUserRef.current === user.id) return;
    handledSignedInUserRef.current = user.id;

    let cancelled = false;
    (async () => {
      let isNewUser = false;
      if (user.provider === "firebase") {
        const redirectRes = await consumeFirebaseRedirectResult();
        if (redirectRes.user && redirectRes.user.uid === user.id) {
          isNewUser = redirectRes.isNewUser;
        } else {
          const fbUser = getFirebaseAuth()?.currentUser;
          if (fbUser) {
            ({ isNewUser } = await syncFirebaseGoogleUserProfile(
              fbUser,
              name.trim() || undefined,
            ));
          }
        }
      } else {
        const targetUser = session?.user ?? { id: user.id, user_metadata: user.user_metadata };
        ({ isNewUser } = await syncGoogleUserProfile(targetUser, name.trim() || undefined));
      }
      if (cancelled) return;
      markSignedInState();
      navigate({
        to: isNewUser ? NEW_USER_ONBOARDING_ROUTE : HOME_ROUTE,
        replace: true,
      });
    })();

    return () => {
      cancelled = true;
    };
  }, [user, session, loading, googleBusy, name, navigate]);

  async function persistName(userId: string) {
    if (!name.trim()) return;
    await supabase.from("profiles").update({ display_name: name.trim() }).eq("id", userId);
  }

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    if (busy || googleBusy) return;
    setAuthNotice(null);
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/onboarding/tour`,
        data: name.trim() ? { display_name: name.trim() } : undefined,
      },
    });
    setBusy(false);
    if (error) {
      const msg = authErrorMessage(error.message);
      setAuthNotice({ tone: "error", text: msg });
      toast.error(msg);
      return;
    }

    if (!data.session) {
      setCheckEmail(true);
      return;
    }

    if (data.user?.id) {
      handledSignedInUserRef.current = data.user.id;
      await persistName(data.user.id);
    }
    markSignedInState();
    navigate({ to: NEW_USER_ONBOARDING_ROUTE, replace: true });
  }

  async function handleGoogle() {
    if (googleInFlightRef.current || busy || googleBusy) return;
    googleInFlightRef.current = true;
    setAuthNotice(null);
    setGoogleBusy(true);

    try {
      const result = await signInWithGoogle({
        preferredDisplayName: name.trim() || undefined,
        redirectPath: "/onboarding/account",
      });

      if (result.redirected) {
        window.setTimeout(() => {
          googleInFlightRef.current = false;
          setGoogleBusy(false);
        }, 8000);
        return;
      }

      googleInFlightRef.current = false;
      setGoogleBusy(false);

      if (result.cancelled) {
        setAuthNotice({
          tone: "info",
          text: "Google sign-in was cancelled. You can try again whenever you're ready.",
        });
        return;
      }

      if (result.error) {
        setAuthNotice({ tone: "error", text: result.error });
        toast.error(result.error);
        return;
      }

      if (result.user) {
        if (handledSignedInUserRef.current !== result.user.id) {
          handledSignedInUserRef.current = result.user.id;
          markSignedInState();
          navigate({
            to: result.isNewUser ? NEW_USER_ONBOARDING_ROUTE : HOME_ROUTE,
            replace: true,
          });
        }
      }
    } catch (err) {
      googleInFlightRef.current = false;
      setGoogleBusy(false);
      const detail = err instanceof Error && err.message ? err.message : null;
      const msg = detail
        ? `Google sign-in failed: ${detail}`
        : "Couldn't complete Google sign-in. Please try again.";
      setAuthNotice({ tone: "error", text: msg });
      toast.error(msg);
    }
  }

  function continueAsGuest() {
    if (typeof window !== "undefined") localStorage.setItem(GUEST_KEY, "true");
    navigate({ to: "/truth" });
  }

  const anyBusy = busy || googleBusy;

  if (checkEmail) {
    return (
      <div className="min-h-[100dvh] flex flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] md:px-8 max-w-md mx-auto w-full animate-fade-in">
        <MobileBackBar label="Back to Truth" fallbackTo="/truth" preferHistory={false} />
        <div className="flex-1 flex flex-col justify-center space-y-3 text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-primary">Selah Guided Way</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] md:text-[32px] md:leading-[1.18]">
            Check your email.
          </h1>
          <p className="text-sm text-muted-foreground">
            We sent a confirmation link to <span className="text-foreground">{email}</span>. Open it
            to finish creating your account, then you&apos;ll land right back here.
          </p>
          <Link
            to={SIGN_IN_ROUTE}
            className="inline-flex min-h-11 items-center justify-center pt-2 text-sm underline underline-offset-4"
          >
            Already confirmed? Sign in
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] md:px-8 md:py-10 max-w-md mx-auto w-full animate-fade-in">
      <MobileBackBar label="Back to Truth" fallbackTo="/truth" preferHistory={false} />
      <div className="flex-1 flex flex-col justify-center space-y-6 py-4">
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-primary">Selah Guided Way</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] md:text-[32px] md:leading-[1.18] text-balance">
            Create your free account.
          </h1>
          <p className="text-muted-foreground text-sm">
            Keep your saved Scripture, connections, and prayer commitments in one quiet place.
          </p>
        </div>

        {authNotice && (
          <div
            role={authNotice.tone === "error" ? "alert" : "status"}
            className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs leading-relaxed ${
              authNotice.tone === "error"
                ? "border-destructive/30 bg-destructive/5 text-foreground"
                : "border-border bg-secondary/50 text-muted-foreground"
            }`}
          >
            {authNotice.tone === "error" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            )}
            <span>{authNotice.text}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleGoogle}
          disabled={anyBusy}
          aria-busy={googleBusy}
          className="w-full min-h-12 inline-flex items-center justify-center gap-2.5 rounded-full border border-border bg-card px-4 py-3 text-sm font-medium hover:bg-accent disabled:opacity-50"
        >
          <svg className="h-4 w-4 shrink-0" viewBox="0 0 48 48" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
            />
            <path
              fill="#4285F4"
              d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
            />
            <path
              fill="#FBBC05"
              d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
            />
            <path
              fill="#34A853"
              d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
            />
          </svg>
          <span>{googleBusy ? "Connecting to Google…" : "Continue with Google"}</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-border" />
          <span className="text-xs text-muted-foreground">or</span>
          <div className="h-px flex-1 bg-border" />
        </div>

        <form onSubmit={handleSignup} className="space-y-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Your name"
            autoComplete="name"
            className="w-full min-h-11 rounded-full border border-border bg-card px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            className="w-full min-h-11 rounded-full border border-border bg-card px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <input
            type="password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (6+ chars)"
            autoComplete="new-password"
            className="w-full min-h-11 rounded-full border border-border bg-card px-4 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <button
            type="submit"
            disabled={anyBusy}
            className="w-full min-h-12 rounded-full bg-gradient-cta px-4 py-3 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
          >
            {busy ? "…" : "Create account"}
          </button>
        </form>

        <div className="space-y-1 text-center pt-1">
          <Link
            to={SIGN_IN_ROUTE}
            className="inline-flex min-h-11 items-center justify-center px-3 text-xs text-muted-foreground hover:text-foreground"
          >
            Already have an account? Sign in
          </Link>
          <div>
            <button
              type="button"
              onClick={continueAsGuest}
              className="inline-flex min-h-11 items-center justify-center px-3 text-xs text-muted-foreground hover:text-foreground"
            >
              Continue browsing as guest
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
