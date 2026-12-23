import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { AlertCircle, Info, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { signInWithGoogle } from "@/lib/google-auth";
import { NEW_USER_ONBOARDING_ROUTE, markSignedInState } from "@/lib/auth-flow";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";

type Props = {
  open: boolean;
  onClose: () => void;
  reason?: string;
  /** When true, modal is non-dismissable (no close X, no backdrop-close, no "Not now"). */
  forced?: boolean;
  title?: string;
};

type Notice = { tone: "error" | "info"; text: string } | null;

/**
 * A gentle prompt shown when a guest tries to do something gated
 * (go deeper, save a verse, post a prayer, or exhaust the free trial).
 */
export function SoftSignupModal({ open, onClose, reason, forced, title }: Props) {
  const navigate = useNavigate();
  const [googleBusy, setGoogleBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const googleInFlightRef = useRef(false);

  useLockBodyScroll(open);

  useEffect(() => {
    if (!open) {
      googleInFlightRef.current = false;
      setGoogleBusy(false);
      setNotice(null);
    }
  }, [open]);

  if (!open) return null;

  async function handleGoogle() {
    if (googleInFlightRef.current || googleBusy) return;
    googleInFlightRef.current = true;
    setNotice(null);
    setGoogleBusy(true);

    try {
      const returnPath =
        typeof window !== "undefined" && window.location.pathname.startsWith("/")
          ? window.location.pathname
          : "/auth";
      const result = await signInWithGoogle({ redirectPath: returnPath });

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
        setNotice({
          tone: "info",
          text: "Google sign-in was cancelled. You can try again anytime.",
        });
        return;
      }

      if (result.error) {
        setNotice({ tone: "error", text: result.error });
        toast.error(result.error);
        return;
      }

      if (result.user) {
        markSignedInState();
        onClose();
        if (result.isNewUser) {
          navigate({ to: NEW_USER_ONBOARDING_ROUTE, replace: true });
        }
      }
    } catch {
      googleInFlightRef.current = false;
      setGoogleBusy(false);
      const msg = "Couldn't complete Google sign-in. Please try again.";
      setNotice({ tone: "error", text: msg });
      toast.error(msg);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/30 backdrop-blur-sm animate-fade-in"
      onClick={() => {
        if (!forced && !googleBusy) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="max-h-[90dvh] overflow-y-auto w-full md:w-[calc(100%-2rem)] md:max-w-sm selah-card rounded-t-3xl md:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:p-6 md:m-3 space-y-4 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-border md:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-cta shadow-soft">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
          {!forced && (
            <button
              type="button"
              onClick={onClose}
              disabled={googleBusy}
              aria-label="Close"
              className="-mr-1.5 -mt-1.5 flex h-11 w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold">{title ?? "Save your journey"}</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {reason ??
              "Create a free account to keep your verses, prayers, and reflections in one quiet place."}
          </p>
        </div>

        {notice && (
          <div
            role={notice.tone === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-2xl border px-3 py-2.5 text-xs leading-relaxed ${
              notice.tone === "error"
                ? "border-destructive/30 bg-destructive/5 text-foreground"
                : "border-border bg-secondary/50 text-muted-foreground"
            }`}
          >
            {notice.tone === "error" ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleGoogle}
            disabled={googleBusy}
            aria-busy={googleBusy}
            className="w-full min-h-12 inline-flex items-center justify-center gap-2.5 rounded-full bg-gradient-cta px-4 py-3 text-sm font-medium text-primary-foreground shadow-soft active:scale-[0.98] disabled:opacity-60"
          >
            <svg className="h-4 w-4 shrink-0 rounded-full bg-white p-0.5" viewBox="0 0 48 48" aria-hidden="true">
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
          <button
            type="button"
            disabled={googleBusy}
            onClick={() => {
              onClose();
              navigate({ to: "/onboarding/account" });
            }}
            className="w-full min-h-12 rounded-full border border-border bg-card px-4 py-3 text-sm font-medium hover:bg-accent disabled:opacity-50"
          >
            Create account with email
          </button>
          <button
            type="button"
            disabled={googleBusy}
            onClick={() => {
              onClose();
              navigate({ to: "/auth" });
            }}
            className="w-full min-h-11 rounded-full px-4 py-2 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            I already have an account
          </button>
          {!forced && (
            <button
              type="button"
              disabled={googleBusy}
              onClick={onClose}
              className="mx-auto flex min-h-11 items-center justify-center px-4 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
            >
              Not now
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Returns true if the user is browsing as a guest (no Supabase session, but onboarded). */
export function isGuest() {
  if (typeof window === "undefined") return false;
  return localStorage.getItem("selah:guest") === "true";
}
