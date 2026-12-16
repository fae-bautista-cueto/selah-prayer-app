import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/hooks/use-auth";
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
  const { user, loading } = useAuth();

  useEffect(() => {
    if (loading) return;
    const onboarded = typeof window !== "undefined" && localStorage.getItem(ONBOARDED_KEY) === "true";
    const guest = typeof window !== "undefined" && localStorage.getItem(GUEST_KEY) === "true";
    // Any signed-in user (Supabase or Google) goes straight to /truth.
    if (user || onboarded || guest) {
      navigate({ to: "/truth", replace: true });
    } else {
      navigate({ to: "/onboarding/welcome", replace: true });
    }
  }, [user, loading, navigate]);

  return <LoadingScreen variant="fullscreen" />;
}
