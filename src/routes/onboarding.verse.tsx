import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { GUEST_KEY } from "@/components/onboarding/OnboardingLayout";
import { SIGN_IN_ROUTE } from "@/lib/auth-flow";

export const Route = createFileRoute("/onboarding/verse")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "John 3:16 — Selah Guided Way" }] }),
  component: VersePage,
});

function VersePage() {
  const navigate = useNavigate();

  function continueAsGuest() {
    if (typeof window !== "undefined") localStorage.setItem(GUEST_KEY, "true");
    navigate({ to: "/truth" });
  }

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-center max-w-2xl mx-auto">
      <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-4 opacity-0 animate-fade-in [animation-delay:0ms] [animation-fill-mode:forwards]">Selah Guided Way</p>
      <p className="text-xs font-medium uppercase tracking-[0.25em] text-truth mb-5 sm:mb-6 opacity-0 animate-fade-in [animation-delay:200ms] [animation-fill-mode:forwards]">John 3:16</p>
      <h1 className="text-balance text-2xl sm:text-3xl font-semibold leading-tight text-foreground md:text-4xl opacity-0 animate-fade-up [animation-delay:450ms] [animation-fill-mode:forwards]">
        "For God so loved the world, that he gave his only Son, that whoever believes in him should not perish but have eternal life."
      </h1>
      <p className="mt-6 sm:mt-8 max-w-sm text-sm sm:text-base text-muted-foreground opacity-0 animate-fade-in [animation-delay:1100ms] [animation-fill-mode:forwards]">
        This is what Selah Guided Way is for — sitting quietly with truth like this, whenever you need it.
      </p>
      <button
        onClick={continueAsGuest}
        className="mt-8 sm:mt-10 inline-flex min-h-12 w-full max-w-sm sm:w-auto items-center justify-center gap-2 rounded-full bg-gradient-cta px-6 py-3 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.02] active:scale-[0.99] opacity-0 animate-fade-up [animation-delay:1400ms] [animation-fill-mode:forwards]"
      >
        <span>Try it with what's on your heart</span>
        <ArrowRight className="h-4 w-4 shrink-0" />
      </button>
      <p className="mt-4 text-xs text-muted-foreground opacity-0 animate-fade-in [animation-delay:1700ms] [animation-fill-mode:forwards]">
        Free to try — no account needed yet.{" "}
        <Link to={SIGN_IN_ROUTE} className="text-foreground hover:underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </div>
  );
}
