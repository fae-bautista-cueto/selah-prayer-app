import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { OnboardingLayout, pillButtonClass, readOnboarding, writeOnboarding } from "@/components/onboarding/OnboardingLayout";

const OPTIONS = [
  "Anxiety","Fear","Grief","Anger","Lust","Confusion",
  "Doubt","Loneliness","Temptation","Loss","Burnout","Relationship struggle",
];

export const Route = createFileRoute("/onboarding/carrying")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const initial = readOnboarding();
  const [selected, setSelected] = useState<string[]>(initial.carrying);
  const [other, setOther] = useState(initial.carrying_other);

  function toggle(o: string) {
    setSelected((prev) => prev.includes(o) ? prev.filter(x => x !== o) : [...prev, o]);
  }

  function next() {
    writeOnboarding({ carrying: selected, carrying_other: other });
    navigate({ to: "/onboarding/engage" });
  }

  return (
    <OnboardingLayout
      step={2}
      title="What are you carrying right now?"
      subtitle="Pick anything that fits. You can change this later."
      onContinue={next}
    >
      <div className="flex flex-wrap gap-2">
        {OPTIONS.map((o) => (
          <button key={o} onClick={() => toggle(o)} className={pillButtonClass(selected.includes(o))}>
            {o}
          </button>
        ))}
      </div>
      <div>
        <label className="text-xs text-muted-foreground mb-2 block">Something else?</label>
        <input
          value={other}
          onChange={(e) => setOther(e.target.value)}
          placeholder="In your own words…"
          className="w-full rounded-2xl border border-border bg-card/60 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>
    </OnboardingLayout>
  );
}
