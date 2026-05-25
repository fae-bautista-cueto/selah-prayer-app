import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { OnboardingLayout, ONBOARDED_KEY, ONBOARDING_KEY, readOnboarding } from "@/components/onboarding/OnboardingLayout";
import { upsertOnboardingProfile, upsertNotificationPreferences } from "@/lib/onboarding.functions";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/onboarding/ready")({
  component: Page,
});

function Page() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const upsert = useServerFn(upsertOnboardingProfile);
  const upsertNotif = useServerFn(upsertNotificationPreferences);
  const [state] = useState(readOnboarding());
  const [destination, setDestination] = useState<"/truth" | "/prayer-map" | "/circles" | "/journal">("/truth");

  useEffect(() => {
    const e = state.engage;
    if (e.includes("Prayer")) setDestination("/prayer-map");
    else if (e.includes("Community")) setDestination("/circles");
    else if (e.includes("Journaling")) setDestination("/journal");
    else setDestination("/truth");
  }, [state.engage]);

  useEffect(() => {
    if (loading) return;
    if (!user) return;
    upsert({
      data: {
        carrying: state.carrying,
        carrying_other: state.carrying_other || null,
        engage: state.engage,
        denomination: state.denomination || null,
        intentions: state.intentions,
      },
    }).catch(() => {});
    upsertNotif({ data: state.notifications }).catch(() => {});
  }, [user, loading, state, upsert, upsertNotif]);

  function enter() {
    localStorage.setItem(ONBOARDED_KEY, "true");
    localStorage.removeItem(ONBOARDING_KEY);
    navigate({ to: destination });
  }

  const recap: string[] = [];
  if (state.carrying[0]) recap.push(`We found some truth for your ${state.carrying[0].toLowerCase()}.`);
  if (state.engage.includes("Prayer")) recap.push("Your prayer space is ready.");
  if (state.engage.includes("Journaling")) recap.push("Your journal is waiting.");
  if (state.engage.includes("Community")) recap.push("A circle is ready when you are.");
  if (recap.length === 0) recap.push("Your quiet space is ready.");

  return (
    <OnboardingLayout
      step={7}
      title="Here's what we've prepared for you."
      onContinue={enter}
      continueLabel="Enter Selah"
      hideSkip
    >
      <ul className="space-y-3">
        {recap.map((r, i) => (
          <li key={i} className="selah-card p-4 text-sm animate-fade-up" style={{ animationDelay: `${i * 80}ms` }}>
            {r}
          </li>
        ))}
      </ul>
    </OnboardingLayout>
  );
}
