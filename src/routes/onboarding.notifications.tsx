import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { OnboardingLayout, readOnboarding, writeOnboarding } from "@/components/onboarding/OnboardingLayout";
import { Switch } from "@/components/ui/switch";

export const Route = createFileRoute("/onboarding/notifications")({
  component: Page,
});

const OPTIONS: Array<{
  key: "notify_prayer_commitment" | "notify_encouragement" | "notify_circle_activity";
  title: string;
  sub: string;
}> = [
  { key: "notify_prayer_commitment", title: "Someone commits to pray for me", sub: "A quiet nudge when a believer joins your prayer" },
  { key: "notify_encouragement", title: "My prayer receives encouragement", sub: "When someone sends you a word of support" },
  { key: "notify_circle_activity", title: "A circle has new activity", sub: "Weekly digest only — never daily noise." },
];

function Page() {
  const navigate = useNavigate();
  const initial = readOnboarding();
  const [prefs, setPrefs] = useState(initial.notifications);

  function toggle(key: typeof OPTIONS[number]["key"]) {
    setPrefs((p) => ({ ...p, [key]: !p[key] }));
  }

  function next() {
    writeOnboarding({ notifications: prefs });
    navigate({ to: "/onboarding/ready" });
  }

  return (
    <OnboardingLayout
      step={6.5}
      title="How do you want to be reached?"
      subtitle="Selah won't flood you. Set this once — change it anytime in settings."
      onContinue={next}
      hideSkip
    >
      <div className="space-y-3">
        {OPTIONS.map((o) => {
          const active = prefs[o.key];
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => toggle(o.key)}
              className="w-full selah-card p-4 md:p-5 text-left flex items-start gap-4 transition-all active:scale-[0.995] hover:border-primary/30"
            >
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground">{o.title}</p>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{o.sub}</p>
              </div>
              <Switch checked={active} onCheckedChange={() => toggle(o.key)} onClick={(e) => e.stopPropagation()} className="mt-1" />
            </button>
          );
        })}
      </div>

      <p className="text-xs text-muted-foreground/80 text-center leading-relaxed pt-2">
        We will never notify you of comments unless you have approved them first.
      </p>
    </OnboardingLayout>
  );
}
