import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Sparkles } from "lucide-react";

export const Route = createFileRoute("/onboarding/welcome")({
  head: () => ({ meta: [{ title: "Welcome to Selah" }] }),
  component: WelcomePage,
});

function WelcomePage() {
  const navigate = useNavigate();
  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center px-6 py-10 text-center animate-fade-in">
      <div className="mb-8 inline-flex h-16 w-16 items-center justify-center rounded-full bg-[var(--gradient-cta)] shadow-soft">
        <Sparkles className="h-7 w-7 text-primary-foreground" />
      </div>
      <p className="text-[10px] uppercase tracking-[0.3em] text-muted-foreground mb-3">Selah</p>
      <h1 className="text-4xl md:text-5xl font-semibold tracking-tight max-w-md text-balance">
        A quiet place for honest faith.
      </h1>
      <p className="mt-5 max-w-sm text-muted-foreground">
        Take a breath. Let's set up your space — one quiet question at a time.
      </p>
      <button
        onClick={() => navigate({ to: "/onboarding/carrying" })}
        className="mt-10 rounded-full bg-[var(--gradient-cta)] px-8 py-3 text-sm font-medium text-primary-foreground shadow-soft transition-transform hover:scale-[1.02] active:scale-[0.99]"
      >
        Begin
      </button>
    </div>
  );
}
