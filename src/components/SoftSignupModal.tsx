import { useNavigate } from "@tanstack/react-router";
import { Sparkles, X } from "lucide-react";

type Props = {
  open: boolean;
  onClose: () => void;
  reason?: string;
  /** When true, modal is non-dismissable (no close X, no backdrop-close, no "Not now"). */
  forced?: boolean;
  title?: string;
};

/**
 * A gentle prompt shown when a guest tries to do something gated
 * (go deeper, save a verse, post a prayer, or exhaust the free trial).
 */
export function SoftSignupModal({ open, onClose, reason, forced, title }: Props) {
  const navigate = useNavigate();
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/30 backdrop-blur-sm animate-fade-in"
      onClick={() => { if (!forced) onClose(); }}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="w-full md:max-w-sm selah-card p-6 m-3 space-y-4 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-gradient-cta shadow-soft">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </div>
          {!forced && (
            <button onClick={onClose} aria-label="Close" className="text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-semibold">{title ?? "Save your journey"}</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {reason ?? "Create a free account to keep your verses, prayers, and reflections in one quiet place."}
          </p>
        </div>
        <div className="space-y-2">
          <button
            onClick={() => { onClose(); navigate({ to: "/onboarding/account" }); }}
            className="w-full rounded-full bg-gradient-cta px-4 py-2.5 text-sm font-medium text-primary-foreground shadow-soft active:scale-[0.98]"
          >
            Create free account
          </button>
          <button
            onClick={() => { onClose(); navigate({ to: "/auth" }); }}
            className="w-full rounded-full border border-border bg-card px-4 py-2.5 text-sm hover:bg-accent"
          >
            I already have an account
          </button>
          {!forced && (
            <button
              onClick={onClose}
              className="block mx-auto text-xs text-muted-foreground hover:text-foreground pt-1"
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
