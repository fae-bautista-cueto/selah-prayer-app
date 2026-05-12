import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { OnboardingLayout, readOnboarding, writeOnboarding } from "@/components/onboarding/OnboardingLayout";
import { BookOpen, HandHeart, Users, NotebookPen } from "lucide-react";
import { cn } from "@/lib/utils";

const OPTIONS = [
  { id: "Scripture & Truth", icon: BookOpen, sub: "I want to read and understand the Word" },
  { id: "Prayer", icon: HandHeart, sub: "I want to pray and be prayed for" },
  { id: "Community", icon: Users, sub: "I want to walk with others" },
  { id: "Journaling", icon: NotebookPen, sub: "I want to reflect privately" },
];

export const Route = createFileRoute("/onboarding/engage")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const initial = readOnboarding();
  const [selected, setSelected] = useState<string[]>(initial.engage);

  function toggle(o: string) {
    setSelected((prev) => prev.includes(o) ? prev.filter(x => x !== o) : [...prev, o]);
  }

  function next() {
    writeOnboarding({ engage: selected });
    navigate({ to: "/onboarding/background" });
  }

  return (
    <OnboardingLayout
      step={3}
      title="How do you want to engage?"
      subtitle="Pick what calls to you. We'll surface those tools first."
      onContinue={next}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {OPTIONS.map(({ id, icon: Icon, sub }) => {
          const active = selected.includes(id);
          return (
            <button
              key={id}
              onClick={() => toggle(id)}
              className={cn(
                "selah-card p-4 text-left flex gap-3 items-start transition-all active:scale-[0.98]",
                active ? "ring-2 ring-primary shadow-soft" : "hover:border-primary/30"
              )}
            >
              <div className={cn("mt-0.5 inline-flex h-8 w-8 items-center justify-center rounded-full", active ? "bg-[var(--gradient-cta)] text-primary-foreground" : "bg-muted text-muted-foreground")}>
                <Icon className="h-4 w-4" />
              </div>
              <div>
                <p className="font-medium text-sm">{id}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>
              </div>
            </button>
          );
        })}
      </div>
    </OnboardingLayout>
  );
}
