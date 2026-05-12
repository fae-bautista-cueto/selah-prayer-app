import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { OnboardingLayout, readOnboarding, writeOnboarding } from "@/components/onboarding/OnboardingLayout";
import { cn } from "@/lib/utils";

const OPTIONS = [
  "Non-denominational","Catholic","Baptist","Pentecostal",
  "Anglican/Episcopal","Methodist","Presbyterian","Lutheran",
  "Orthodox","Other Christian","Still figuring it out","Prefer not to say",
];

export const Route = createFileRoute("/onboarding/background")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const initial = readOnboarding();
  const [selected, setSelected] = useState<string>(initial.denomination);

  function next() {
    writeOnboarding({ denomination: selected });
    navigate({ to: "/onboarding/intentions" });
  }

  return (
    <OnboardingLayout
      step={4}
      title="What is your faith background?"
      subtitle="Helps us match the tone and translation of scripture we show."
      onContinue={next}
    >
      <ul className="max-h-[55vh] overflow-y-auto space-y-2 pr-1">
        {OPTIONS.map((o) => {
          const active = selected === o;
          return (
            <li key={o}>
              <button
                onClick={() => setSelected(active ? "" : o)}
                className={cn(
                  "w-full text-left rounded-2xl border px-4 py-3 text-sm transition-all active:scale-[0.99]",
                  active
                    ? "bg-[var(--gradient-cta)] text-primary-foreground border-transparent shadow-soft"
                    : "bg-card/60 border-border hover:border-primary/40"
                )}
              >
                {o}
              </button>
            </li>
          );
        })}
      </ul>
    </OnboardingLayout>
  );
}
