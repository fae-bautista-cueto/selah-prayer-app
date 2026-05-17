import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { GUEST_KEY, ONBOARDED_KEY } from "@/components/onboarding/OnboardingLayout";
import { getOnboardingStatus } from "@/lib/onboarding.functions";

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
      if (data.session) {
        // Check whether the user has actually completed onboarding (covers OAuth signups).
        try {
          const status = await getOnboardingStatus();
          if (cancelled) return;
          if (!status.completed) {
            navigate({ to: "/onboarding/welcome", replace: true });
            return;
          }
        } catch {
          // If status check fails, fall through to /truth rather than blocking.
        }
        navigate({ to: "/truth", replace: true });
      } else if (onboarded || guest) {
        navigate({ to: "/truth", replace: true });
      } else {
        navigate({ to: "/onboarding/welcome", replace: true });
      }
    })();
    return () => { cancelled = true; };
  }, [navigate]);

  return (
    <div className="min-h-[100dvh] flex items-center justify-center text-sm text-muted-foreground animate-fade-in">
      …
    </div>
  );
}
