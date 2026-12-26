import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/onboarding/welcome")({
  staticData: { sitemap: false },
  head: () => ({ meta: [{ title: "Welcome to Selah Guided Way" }] }),
  component: WelcomePage,
});

function WelcomePage() {
  const navigate = useNavigate();
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-5 pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2.5rem,env(safe-area-inset-bottom))] text-center animate-fade-in">
      <div className="mb-8 inline-flex h-16 w-16 items-center justify-center rounded-full bg-primary shadow-soft">
        <Sparkles className="h-7 w-7 text-primary-foreground" />
      </div>
      <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-3">Selah Guided Way</p>
      <h1 className="text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight max-w-md text-balance">
        A quiet guided way for honest faith.
      </h1>
      <p className="mt-5 max-w-sm text-sm sm:text-base text-muted-foreground">
        Take a breath. Let's begin together.
      </p>
      <button
        onClick={() => navigate({ to: "/onboarding/verse" })}
        className="mt-10 min-h-12 w-full max-w-xs sm:w-auto rounded-full bg-foreground px-8 py-3 text-sm font-medium text-background shadow-soft transition-transform hover:scale-[1.02] active:scale-[0.99]"
      >
        Begin
      </button>
    </div>
  );
}
