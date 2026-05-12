import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { OnboardingLayout, pillButtonClass, readOnboarding, writeOnboarding } from "@/components/onboarding/OnboardingLayout";

const OPTIONS = [
  "Peace in hard times","Grow closer to God","Find answers in scripture",
  "Pray for others","Be prayed for","Break a pattern or habit",
  "Reconnect with faith","Stay consistent in prayer",
];

export const Route = createFileRoute("/onboarding/intentions")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const initial = readOnboarding();
  const [selected, setSelected] = useState<string[]>(initial.intentions);

  function toggle(o: string) {
    setSelected((prev) => prev.includes(o) ? prev.filter(x => x !== o) : [...prev, o]);
  }

  function next() {
    writeOnboarding({ intentions: selected });
    navigate({ to: "/onboarding/account" });
  }

  return (
    <OnboardingLayout
      step={5}
      title="What do you hope to find here?"
      subtitle="We'll personalize prompts and circle suggestions to match."
      onContinue={next}
    >
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((o) => (
          <button key={o} onClick={() => toggle(o)} className={pillButtonClass(selected.includes(o))}>
            {o}
          </button>
        ))}
      </div>
    </OnboardingLayout>
  );
}
