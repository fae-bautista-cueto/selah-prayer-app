import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ReactNode } from "react";

type Props = {
  step: number;
  total?: number;
  title: string;
  subtitle?: string;
  onContinue?: () => void;
  continueDisabled?: boolean;
  continueLabel?: string;
  skipTo?: string;
  hideSkip?: boolean;
  children: ReactNode;
};

export function OnboardingLayout({
  step,
  total = 7,
  title,
  subtitle,
  onContinue,
  continueDisabled,
  continueLabel = "Continue",
  skipTo = "/onboarding/account",
  hideSkip,
  children,
}: Props) {
  const navigate = useNavigate();
  const router = useRouter();
  const pct = Math.round((step / total) * 100);

  function handleBack() {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.history.back();
      return;
    }
    void navigate({ to: "/onboarding/welcome" });
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-8 md:py-10 max-w-2xl mx-auto w-full animate-fade-in">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="inline-flex min-h-11 -ml-2 shrink-0 items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-medium text-muted-foreground transition hover:bg-secondary/70 hover:text-foreground active:scale-95"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </button>
        <div className="flex-1 h-1 rounded-full bg-muted overflow-hidden">
          <div
            className="h-full bg-gradient-cta transition-all duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        {!hideSkip && (
          <Link
            to={skipTo}
            className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-muted-foreground hover:text-foreground rounded-full px-3 py-1.5 hover:bg-background/60 transition"
          >
            Skip
          </Link>
        )}
      </div>

      <div className="flex-1 flex flex-col justify-center py-8 space-y-6">
        <div className="space-y-2">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-primary tabular-nums">
            Step {step} of {total}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px] md:text-[32px] md:leading-[1.18] text-balance">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground text-pretty leading-relaxed">{subtitle}</p>}
        </div>

        <div className="space-y-4">{children}</div>
      </div>

      {onContinue && (
        <div className="sticky bottom-0 pt-4 pb-2 bg-gradient-to-t from-background via-background/90 to-transparent">
          <button
            onClick={onContinue}
            disabled={continueDisabled}
            className="w-full min-h-12 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-cta px-6 py-3 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
          >
            {continueLabel} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

export const ONBOARDING_KEY = "selah:onboarding";
export const ONBOARDED_KEY = "selah:onboarded";
export const GUEST_KEY = "selah:guest";

export type NotificationPrefs = {
  notify_prayer_commitment: boolean;
  notify_encouragement: boolean;
  notify_circle_activity: boolean;
};

export type OnboardingState = {
  carrying: string[];
  carrying_other: string;
  engage: string[];
  denomination: string;
  intentions: string[];
  notifications: NotificationPrefs;
};

export function readOnboarding(): OnboardingState {
  if (typeof window === "undefined") return defaultOnboarding();
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return defaultOnboarding();
    const parsed = JSON.parse(raw);
    const d = defaultOnboarding();
    return { ...d, ...parsed, notifications: { ...d.notifications, ...(parsed.notifications ?? {}) } };
  } catch {
    return defaultOnboarding();
  }
}

export function writeOnboarding(patch: Partial<OnboardingState>) {
  if (typeof window === "undefined") return;
  const cur = readOnboarding();
  const next = { ...cur, ...patch };
  localStorage.setItem(ONBOARDING_KEY, JSON.stringify(next));
}

export function defaultOnboarding(): OnboardingState {
  return {
    carrying: [],
    carrying_other: "",
    engage: [],
    denomination: "",
    intentions: [],
    notifications: {
      notify_prayer_commitment: true,
      notify_encouragement: true,
      notify_circle_activity: true,
    },
  };
}

export function pillButtonClass(active: boolean) {
  return [
    "rounded-full px-4 py-2 text-sm font-medium border transition-all",
    "active:scale-[0.97]",
    active
      ? "bg-gradient-cta text-primary-foreground border-transparent shadow-soft"
      : "bg-background/60 text-foreground border-border hover:border-primary/40 hover:bg-background/80",
  ].join(" ");
}
