import { useEffect } from "react";
import { createFileRoute, Outlet, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { getFirebaseAuth } from "@/integrations/firebase/client";
import { SIGN_IN_ROUTE } from "@/lib/auth-flow";
import { LoadingScreen } from "@/components/LoadingScreen";

export const Route = createFileRoute("/_authenticated")({
  staticData: { sitemap: "exclude-subtree" },
  // The account session lives in client-side storage (Firebase / Supabase),
  // so checking auth after hydration avoids SSR mismatches while gating routes.
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const hasLiveFirebaseUser =
    typeof window !== "undefined" && Boolean(getFirebaseAuth()?.currentUser);

  useEffect(() => {
    if (loading || user || hasLiveFirebaseUser) return;
    navigate({ to: SIGN_IN_ROUTE, replace: true });
  }, [loading, user, hasLiveFirebaseUser, navigate]);

  if (loading || !user) {
    return <LoadingScreen variant="fullscreen" />;
  }

  return <Outlet />;
}
