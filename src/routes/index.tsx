import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { GUEST_KEY, ONBOARDED_KEY } from "@/components/onboarding/OnboardingLayout";
import { LoadingScreen } from "@/components/LoadingScreen";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Selah — A quiet place for honest faith" },
      { name: "description", content: "Find biblical truth for your struggle. Pray, reflect, and walk with others." },
    ],
  }),
  component: BootstrapPage,
});

function BootstrapPage() {
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const onboarded = typeof window !== "undefined" && localStorage.getItem(ONBOARDED_KEY) === "true";
      const guest = typeof window !== "undefined" && localStorage.getItem(GUEST_KEY) === "true";
      const { data } = await supabase.auth.getSession();
      if (cancelled) return;
      // Any signed-in user goes straight to /truth — onboarding only applies to first-time guests.
      if (data.session || onboarded || guest) {
        navigate({ to: "/truth", replace: true });
      } else {
        navigate({ to: "/onboarding/welcome", replace: true });
      }
    })();
    return () => { cancelled = true; };
  }, [navigate]);

  return <LoadingScreen variant="fullscreen" />;
}
